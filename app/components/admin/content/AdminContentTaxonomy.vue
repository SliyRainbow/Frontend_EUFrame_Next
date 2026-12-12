<script setup lang="ts">
/**
 * 管理五类作品下的分类维度和子分类词项：
 * 顶栏统一承载分区切换与统计汇总，每个分类维度与所属子分类表收纳为独立的一体化卡片，
 * 并按父子层级顺序缩进展示词项。停用分类保留已有作品关联。
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from '#imports'
import PageHeader from '../../content/common/PageHeader.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../AdminListToolbar.vue'
import AdminStatusBadge from '../AdminStatusBadge.vue'
import EmptyState from '../../ui/EmptyState.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import {
  createAdminTaxonomyDimension,
  createAdminTaxonomyTerm,
  fetchAdminTaxonomy,
  updateAdminTaxonomyDimension,
  updateAdminTaxonomyTerm
} from '../../../features/content/api/taxonomyAdmin'
import type {
  ContentTaxonomyDimension,
  ContentTaxonomyTerm,
  ContentType,
  TaxonomySelectionMode
} from '../../../features/content/api/taxonomy'

interface FlattenedTermRow {
  term: ContentTaxonomyTerm
  depth: number
  parentLabel: string
}

const { t } = useI18n()
const feedback = useFeedback()

const TYPES: ContentType[] = ['VIDEO', 'MUSIC', 'LITERATURE', 'GALLERY', 'GAME']

const dimensions = ref<ContentTaxonomyDimension[]>([])
const pending = ref(false)
const loaded = ref(false)
const saving = ref(false)
/** 当前选中的分区，永远是一个具体分区（不存在「全部」态），保证「新增维度」始终可用。 */
const activeDomain = ref<ContentType>('VIDEO')

/** null 关闭；'create' 新建；否则为编辑目标维度。 */
const editingDimension = ref<'create' | ContentTaxonomyDimension | null>(null)
/** null 关闭；否则携带目标维度（term=null 新建）或维度 + 子分类（编辑）。 */
const editingTerm = ref<{ dimension: ContentTaxonomyDimension; term: ContentTaxonomyTerm | null } | null>(null)

const dimensionForm = reactive({
  key: '',
  nameZh: '',
  nameEn: '',
  description: '',
  selectionMode: 'MULTI' as TaxonomySelectionMode,
  active: true,
  position: 0
})

const termForm = reactive({
  key: '',
  nameZh: '',
  nameEn: '',
  description: '',
  parentId: '',
  active: true,
  position: 0
})

const { sessionKey } = useAuthSession()
const reads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)
watch(sessionKey, () => {
  dimensions.value = []
  pending.value = false
  loaded.value = false
  saving.value = false
  editingDimension.value = null
  editingTerm.value = null
  Object.assign(dimensionForm, { key: '', nameZh: '', nameEn: '', description: '', selectionMode: 'MULTI', active: true, position: 0 })
  Object.assign(termForm, { key: '', nameZh: '', nameEn: '', description: '', parentId: '', active: true, position: 0 })
}, { flush: 'sync' })

const toolbarTabs = computed<AdminToolbarTab[]>(() =>
  TYPES.map(type => ({
    key: type,
    label: t(`admin.taxonomy.types.${type}`)
  }))
)

const domainDimensions = computed(() =>
  dimensions.value
    .filter(dimension => dimension.articleType === activeDomain.value)
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
)

const domainTermTotal = computed(() =>
  domainDimensions.value.reduce((sum, dimension) => sum + dimension.terms.length, 0)
)

const toolbarSummary = computed(() =>
  t('admin.taxonomy.toolbarSummary', {
    dimensions: domainDimensions.value.length,
    terms: domainTermTotal.value
  })
)

function onSelectDomain(key: string) {
  if ((TYPES as readonly string[]).includes(key)) {
    activeDomain.value = key as ContentType
  }
}

/**
 * 将同一维度下的子分类按「顶层项 → 子项」树序拍平，避免子分类与父分类在表格中脱节。
 */
function flattenTerms(dimension: ContentTaxonomyDimension): FlattenedTermRow[] {
  const sorted = [...dimension.terms].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
  const byId = new Map(sorted.map(item => [item.id, item]))
  const childrenByParent = new Map<string | null, ContentTaxonomyTerm[]>()

  for (const term of sorted) {
    const validParent = term.parentId && byId.has(term.parentId) ? term.parentId : null
    const group = childrenByParent.get(validParent) ?? []
    group.push(term)
    childrenByParent.set(validParent, group)
  }

  const visited = new Set<string>()
  const result: FlattenedTermRow[] = []

  function walk(parentId: string | null, depth: number) {
    const group = childrenByParent.get(parentId) ?? []
    for (const term of group) {
      if (visited.has(term.id)) continue
      visited.add(term.id)
      const parentLabel = parentId ? (byId.get(parentId)?.nameZh ?? t('admin.taxonomy.root')) : t('admin.taxonomy.root')
      result.push({ term, depth, parentLabel })
      walk(term.id, Math.min(depth + 1, 4))
    }
  }

  walk(null, 0)
  for (const term of sorted) {
    if (!visited.has(term.id)) {
      result.push({
        term,
        depth: 0,
        parentLabel: term.parentId ? (byId.get(term.parentId)?.nameZh ?? t('admin.taxonomy.root')) : t('admin.taxonomy.root')
      })
    }
  }
  return result
}

/** 父分类候选=同维度内除自己以外的项；更深的环路由后端 V39 触发器兜住。 */
function parentOptions(dimension: ContentTaxonomyDimension, exclude: ContentTaxonomyTerm | null) {
  return dimension.terms.filter(term => term.id !== exclude?.id)
}

async function load() {
  const request = reads.begin(true)
  pending.value = true
  try {
    const catalog = await fetchAdminTaxonomy(undefined, { signal: request.signal })
    if (request.current()) {
      dimensions.value = catalog.dimensions
      loaded.value = true
    }
  } catch (error) {
    if (request.current()) handleError(error, t('admin.taxonomy.loadFailed'))
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function handleError(error: unknown, fallback: string) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : fallback)
}

// ---- 维度 ----
function openCreateDimension() {
  editingDimension.value = 'create'
  Object.assign(dimensionForm, {
    key: '',
    nameZh: '',
    nameEn: '',
    description: '',
    selectionMode: 'MULTI' as TaxonomySelectionMode,
    active: true,
    position: (domainDimensions.value.length + 1) * 10
  })
}

function openEditDimension(dimension: ContentTaxonomyDimension) {
  editingDimension.value = dimension
  Object.assign(dimensionForm, {
    key: dimension.key,
    nameZh: dimension.nameZh,
    nameEn: dimension.nameEn,
    description: dimension.description ?? '',
    selectionMode: dimension.selectionMode,
    active: dimension.active,
    position: dimension.position
  })
}

async function saveDimension() {
  if (saving.value || !editingDimension.value) return
  const request = writes.begin()
  const target = editingDimension.value
  const payload = {
    key: dimensionForm.key.trim(),
    nameZh: dimensionForm.nameZh.trim(),
    nameEn: dimensionForm.nameEn.trim(),
    description: dimensionForm.description.trim() || null,
    selectionMode: dimensionForm.selectionMode,
    active: dimensionForm.active,
    position: dimensionForm.position
  }
  saving.value = true
  try {
    if (target === 'create') {
      await createAdminTaxonomyDimension(activeDomain.value, payload, { signal: request.signal })
      if (!request.current()) return
      feedback.success(t('admin.taxonomy.dimensionCreated'))
    } else {
      await updateAdminTaxonomyDimension(target.id, payload, { signal: request.signal })
      if (!request.current()) return
      feedback.success(t('admin.taxonomy.dimensionSaved'))
    }
    if (editingDimension.value === target) editingDimension.value = null
    await load()
  } catch (error) {
    if (request.current()) handleError(error, t('admin.taxonomy.saveFailed'))
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

// ---- 子分类 ----
function openCreateTerm(dimension: ContentTaxonomyDimension) {
  editingTerm.value = { dimension, term: null }
  Object.assign(termForm, {
    key: '',
    nameZh: '',
    nameEn: '',
    description: '',
    parentId: '',
    active: true,
    position: (dimension.terms.length + 1) * 10
  })
}

function openEditTerm(dimension: ContentTaxonomyDimension, term: ContentTaxonomyTerm) {
  editingTerm.value = { dimension, term }
  Object.assign(termForm, {
    key: term.key,
    nameZh: term.nameZh,
    nameEn: term.nameEn,
    description: term.description ?? '',
    parentId: term.parentId ?? '',
    active: term.active,
    position: term.position
  })
}

async function saveTerm() {
  const context = editingTerm.value
  if (saving.value || !context) return
  const request = writes.begin()
  const payload = {
    key: termForm.key.trim(),
    nameZh: termForm.nameZh.trim(),
    nameEn: termForm.nameEn.trim(),
    description: termForm.description.trim() || null,
    parentId: termForm.parentId || null,
    active: termForm.active,
    position: termForm.position
  }
  saving.value = true
  try {
    if (!context.term) {
      await createAdminTaxonomyTerm(context.dimension.id, payload, { signal: request.signal })
      if (!request.current()) return
      feedback.success(t('admin.taxonomy.termCreated'))
    } else {
      await updateAdminTaxonomyTerm(context.term.id, payload, { signal: request.signal })
      if (!request.current()) return
      feedback.success(t('admin.taxonomy.termSaved'))
    }
    if (editingTerm.value === context) editingTerm.value = null
    await load()
  } catch (error) {
    if (request.current()) handleError(error, t('admin.taxonomy.saveFailed'))
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

// ---- Material Web 事件取值 ----
function selectedFromEvent(event: Event): boolean {
  return (event.target as EventTarget & { selected?: boolean }).selected ?? false
}

onMounted(() => { void load() })
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-taxonomy-page" class="space-y-5 pb-8">
    <PageHeader
      icon="i-lucide-tags"
      :title="t('admin.taxonomy.title')"
      :description="t('admin.taxonomy.description')"
    >
      <template #actions>
        <md-filled-button
          type="button"
          :disabled="pending || saving"
          data-testid="admin-taxonomy-dimension-create"
          @click="openCreateDimension"
        >
          <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
          {{ t('admin.taxonomy.newDimension') }}
        </md-filled-button>
      </template>
    </PageHeader>

    <AdminListToolbar
      :tabs="toolbarTabs"
      :active-key="activeDomain"
      :tabs-label="t('admin.taxonomy.typeFilter')"
      :count-label="toolbarSummary"
      :pending="pending"
      :searchable="false"
      test-id="admin-taxonomy"
      @update:active-key="onSelectDomain"
      @refresh="load"
    />

    <div v-if="pending && !loaded" class="space-y-4">
      <div v-for="placeholder in 2" :key="placeholder" class="ef-shimmer h-52 rounded-3xl" />
    </div>

    <div
      v-else-if="!domainDimensions.length"
      data-testid="admin-taxonomy-empty"
      class="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-6 py-14 text-center"
    >
      <div class="grid size-12 place-items-center rounded-2xl bg-[var(--md-sys-color-primary-container)]/65 text-[var(--md-sys-color-on-primary-container)]">
        <UIcon name="i-lucide-layers" class="size-6" />
      </div>
      <h2 class="mt-4 text-base font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ t('admin.taxonomy.empty') }}
      </h2>
      <p class="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('admin.taxonomy.emptyHint') }}
      </p>
      <md-filled-tonal-button
        type="button"
        class="mt-5"
        @click="openCreateDimension"
      >
        <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
        {{ t('admin.taxonomy.newDimension') }}
      </md-filled-tonal-button>
    </div>

    <div v-else class="space-y-5">
      <section
        v-for="dimension in domainDimensions"
        :key="dimension.id"
        data-testid="admin-taxonomy-dimension"
        class="overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface)]"
      >
        <!-- 维度一体式头部：标题、英文副标、标识与状态徽章聚合在左，维度编辑与新增子分类对齐在右 -->
        <header class="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--md-sys-color-outline-variant)]/70 bg-[var(--md-sys-color-surface-container-low)]/85 px-5 py-4">
          <div class="flex min-w-0 items-start gap-3.5">
            <div
              class="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl border border-[var(--md-sys-color-outline-variant)]/55 bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-primary)]"
              aria-hidden="true"
            >
              <UIcon name="i-lucide-layers" class="size-4" />
            </div>

            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="text-base font-semibold text-[var(--md-sys-color-on-surface)]">
                  {{ dimension.nameZh }}
                </h3>
                <span v-if="dimension.nameEn" class="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
                  {{ dimension.nameEn }}
                </span>
                <code class="rounded-md border border-[var(--md-sys-color-outline-variant)]/65 bg-[var(--md-sys-color-surface)] px-2 py-0.5 font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ dimension.key }}
                </code>
                <AdminStatusBadge
                  size="sm"
                  tone="info"
                  :label="dimension.selectionMode === 'SINGLE' ? t('admin.taxonomy.single') : t('admin.taxonomy.multi')"
                />
                <AdminStatusBadge
                  size="sm"
                  :tone="dimension.active ? 'success' : 'neutral'"
                  :label="dimension.active ? t('admin.taxonomy.active') : t('admin.taxonomy.inactive')"
                />
              </div>

              <div class="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                <span>{{ t('admin.taxonomy.dimensionTermCount', { count: dimension.terms.length }) }}</span>
                <span aria-hidden="true">·</span>
                <span class="tabular-nums">{{ t('admin.taxonomy.dimensionPosition', { position: dimension.position }) }}</span>
                <template v-if="dimension.description">
                  <span aria-hidden="true">·</span>
                  <span class="line-clamp-1">{{ dimension.description }}</span>
                </template>
              </div>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-2">
            <md-text-button
              type="button"
              data-testid="admin-taxonomy-dimension-edit"
              @click="openEditDimension(dimension)"
            >
              <UIcon slot="icon" name="i-lucide-pencil" class="size-4" />
              {{ t('admin.taxonomy.editDimensionAction') }}
            </md-text-button>
            <md-filled-tonal-button
              type="button"
              data-testid="admin-taxonomy-term-create"
              @click="openCreateTerm(dimension)"
            >
              <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
              {{ t('admin.taxonomy.addTerm') }}
            </md-filled-tonal-button>
          </div>
        </header>

        <!-- 维度内嵌子分类表：与卡片头部共享外框，消除悬浮割裂感 -->
        <div :data-testid="`admin-taxonomy-terms-${dimension.id}`" class="min-w-0 overflow-x-auto">
          <div v-if="!dimension.terms.length" class="px-5 py-8">
            <EmptyState compact :message="t('admin.taxonomy.noTerms')" />
          </div>
          <table v-else class="w-full text-sm">
            <thead class="border-b border-[var(--md-sys-color-outline-variant)]/55 bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface-variant)]">
              <tr>
                <th class="h-10 px-5 text-left text-xs font-semibold tracking-wide">
                  {{ t('admin.taxonomy.columns.name') }}
                </th>
                <th class="h-10 w-44 px-4 text-left text-xs font-semibold tracking-wide">
                  {{ t('admin.taxonomy.columns.key') }}
                </th>
                <th class="h-10 w-40 px-4 text-left text-xs font-semibold tracking-wide">
                  {{ t('admin.taxonomy.columns.parent') }}
                </th>
                <th class="h-10 w-24 px-4 text-right text-xs font-semibold tracking-wide">
                  {{ t('admin.taxonomy.columns.position') }}
                </th>
                <th class="h-10 w-28 px-4 text-left text-xs font-semibold tracking-wide">
                  {{ t('admin.taxonomy.columns.status') }}
                </th>
                <th class="h-10 w-24 px-5 text-right text-xs font-semibold tracking-wide">
                  {{ t('admin.taxonomy.columns.actions') }}
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]/45">
              <tr
                v-for="row in flattenTerms(dimension)"
                :key="row.term.id"
                class="transition-colors hover:bg-[var(--md-sys-color-surface-container-low)]/65"
              >
                <td class="px-5 py-3">
                  <div
                    class="flex min-w-0 items-start gap-2"
                    :style="row.depth > 0 ? { paddingInlineStart: `${row.depth * 1.25}rem` } : undefined"
                  >
                    <span
                      v-if="row.depth > 0"
                      aria-hidden="true"
                      class="mt-0.5 select-none font-mono text-xs text-[var(--md-sys-color-outline)]"
                    >└─</span>
                    <div class="min-w-0">
                      <div class="flex flex-wrap items-baseline gap-2">
                        <span class="font-medium text-[var(--md-sys-color-on-surface)]">{{ row.term.nameZh }}</span>
                        <span v-if="row.term.nameEn" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ row.term.nameEn }}</span>
                      </div>
                      <p v-if="row.term.description" class="mt-0.5 line-clamp-1 text-xs text-[var(--md-sys-color-on-surface-variant)]/85">
                        {{ row.term.description }}
                      </p>
                    </div>
                  </div>
                </td>
                <td class="px-4 py-3">
                  <code class="rounded-md bg-[var(--md-sys-color-surface-container-low)] px-2 py-0.5 font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
                    {{ row.term.key }}
                  </code>
                </td>
                <td class="px-4 py-3">
                  <span
                    class="text-xs"
                    :class="row.depth > 0 ? 'font-medium text-[var(--md-sys-color-on-surface)]' : 'text-[var(--md-sys-color-on-surface-variant)]'"
                  >
                    {{ row.parentLabel }}
                  </span>
                </td>
                <td class="px-4 py-3 text-right font-mono text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                  {{ row.term.position }}
                </td>
                <td class="px-4 py-3">
                  <AdminStatusBadge
                    size="sm"
                    :tone="row.term.active ? 'success' : 'neutral'"
                    :label="row.term.active ? t('admin.taxonomy.active') : t('admin.taxonomy.inactive')"
                  />
                </td>
                <td class="px-5 py-2.5 text-right">
                  <md-text-button
                    type="button"
                    data-testid="admin-taxonomy-term-edit"
                    @click="openEditTerm(dimension, row.term)"
                  >
                    {{ t('admin.common.edit') }}
                  </md-text-button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- 维度 新建/编辑 -->
    <ModalDialog
      :open="editingDimension !== null"
      data-testid="admin-taxonomy-dimension-dialog"
      icon="i-lucide-layers"
      :title="editingDimension === 'create' ? t('admin.taxonomy.newDimension') : t('admin.taxonomy.editDimension')"
      max-width="32rem"
      @close="editingDimension = null"
    >
      <div class="ui-dialog-form">
        <p class="ui-dialog-lead">{{ t('admin.taxonomy.newDimensionHint') }}</p>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.taxonomy.key') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model.trim="dimensionForm.key"
              type="text"
              data-testid="admin-taxonomy-dimension-key"
              :placeholder="t('admin.taxonomy.key')"
              :disabled="editingDimension !== 'create'"
              maxlength="64"
              class="ui-dialog-field__input"
            >
          </label>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('admin.taxonomy.nameZh') }}</span>
            <label class="ui-dialog-field">
              <input
                v-model="dimensionForm.nameZh"
                type="text"
                data-testid="admin-taxonomy-dimension-name-zh"
                :placeholder="t('admin.taxonomy.nameZh')"
                required
                maxlength="100"
                class="ui-dialog-field__input"
              >
            </label>
          </div>
          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('admin.taxonomy.nameEn') }}</span>
            <label class="ui-dialog-field">
              <input
                v-model="dimensionForm.nameEn"
                type="text"
                data-testid="admin-taxonomy-dimension-name-en"
                :placeholder="t('admin.taxonomy.nameEn')"
                required
                maxlength="100"
                class="ui-dialog-field__input"
              >
            </label>
          </div>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.taxonomy.descriptionField') }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="dimensionForm.description"
              rows="2"
              :placeholder="t('admin.taxonomy.descriptionField')"
              maxlength="1000"
              class="ui-dialog-field__input"
            />
          </label>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('admin.taxonomy.selectionMode') }}</span>
            <label class="ui-dialog-field ui-dialog-field--select">
              <select
                v-model="dimensionForm.selectionMode"
                data-testid="admin-taxonomy-dimension-mode"
                :aria-label="t('admin.taxonomy.selectionMode')"
                class="ui-dialog-field__input"
              >
                <option value="MULTI">{{ t('admin.taxonomy.multi') }}</option>
                <option value="SINGLE">{{ t('admin.taxonomy.single') }}</option>
              </select>
            </label>
          </div>
          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('admin.taxonomy.position') }}</span>
            <label class="ui-dialog-field">
              <input
                v-model.number="dimensionForm.position"
                type="number"
                :placeholder="t('admin.taxonomy.position')"
                min="0"
                max="1000000"
                class="ui-dialog-field__input"
              >
            </label>
          </div>
        </div>
        <label class="flex cursor-pointer items-center gap-3 px-0.5 text-sm">
          <md-switch :selected="dimensionForm.active" @change="dimensionForm.active = selectedFromEvent($event)" />
          {{ t('admin.taxonomy.active') }}
        </label>
      </div>

      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="editingDimension = null">{{ t('admin.common.cancel') }}</button>
        <button
          type="button"
          data-testid="admin-taxonomy-dimension-save"
          :disabled="saving || !dimensionForm.key.trim() || !dimensionForm.nameZh.trim() || !dimensionForm.nameEn.trim()"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="saveDimension"
        >
          {{ t('admin.common.save') }}
        </button>
      </template>
    </ModalDialog>

    <!-- 子分类 新建/编辑 -->
    <ModalDialog
      :open="editingTerm !== null"
      data-testid="admin-taxonomy-term-dialog"
      icon="i-lucide-tag"
      :title="editingTerm?.term ? t('admin.taxonomy.editTerm') : t('admin.taxonomy.addTerm')"
      max-width="32rem"
      @close="editingTerm = null"
    >
      <div class="ui-dialog-form">
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.taxonomy.key') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model.trim="termForm.key"
              type="text"
              data-testid="admin-taxonomy-term-key"
              :placeholder="t('admin.taxonomy.key')"
              :disabled="!!editingTerm?.term"
              maxlength="64"
              class="ui-dialog-field__input"
            >
          </label>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('admin.taxonomy.nameZh') }}</span>
            <label class="ui-dialog-field">
              <input
                v-model="termForm.nameZh"
                type="text"
                data-testid="admin-taxonomy-term-name-zh"
                :placeholder="t('admin.taxonomy.nameZh')"
                required
                maxlength="100"
                class="ui-dialog-field__input"
              >
            </label>
          </div>
          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('admin.taxonomy.nameEn') }}</span>
            <label class="ui-dialog-field">
              <input
                v-model="termForm.nameEn"
                type="text"
                data-testid="admin-taxonomy-term-name-en"
                :placeholder="t('admin.taxonomy.nameEn')"
                required
                maxlength="100"
                class="ui-dialog-field__input"
              >
            </label>
          </div>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.taxonomy.descriptionField') }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="termForm.description"
              rows="2"
              :placeholder="t('admin.taxonomy.descriptionField')"
              maxlength="1000"
              class="ui-dialog-field__input"
            />
          </label>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div v-if="editingTerm" class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('admin.taxonomy.parent') }}</span>
            <label class="ui-dialog-field ui-dialog-field--select">
              <select
                v-model="termForm.parentId"
                data-testid="admin-taxonomy-term-parent"
                :aria-label="t('admin.taxonomy.parent')"
                class="ui-dialog-field__input"
              >
                <option value="">{{ t('admin.taxonomy.root') }}</option>
                <option
                  v-for="option in parentOptions(editingTerm.dimension, editingTerm.term)"
                  :key="option.id"
                  :value="option.id"
                >
                  {{ option.nameZh }}
                </option>
              </select>
            </label>
          </div>
          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('admin.taxonomy.position') }}</span>
            <label class="ui-dialog-field">
              <input
                v-model.number="termForm.position"
                type="number"
                :placeholder="t('admin.taxonomy.position')"
                min="0"
                max="1000000"
                class="ui-dialog-field__input"
              >
            </label>
          </div>
        </div>
        <label class="flex cursor-pointer items-center gap-3 px-0.5 text-sm">
          <md-switch :selected="termForm.active" @change="termForm.active = selectedFromEvent($event)" />
          {{ t('admin.taxonomy.active') }}
        </label>
      </div>

      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="editingTerm = null">{{ t('admin.common.cancel') }}</button>
        <button
          type="button"
          data-testid="admin-taxonomy-term-save"
          :disabled="saving || !termForm.key.trim() || !termForm.nameZh.trim() || !termForm.nameEn.trim()"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="saveTerm"
        >
          {{ t('admin.common.save') }}
        </button>
      </template>
    </ModalDialog>
  </section>
</template>
