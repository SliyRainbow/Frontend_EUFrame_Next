<script setup lang="ts">
/**
 * 管理端·内容分类目录：按内容分区维护「分类维度 + 子分类」。
 *
 * 布局与论坛管理页对齐：顶部分区标签页（视频/音乐/文学/图集/游戏）切换，
 * 选中的分区下列出它的分类维度，每个维度直接内联展示自己的子分类表格。
 *
 * 分区（VIDEO/MUSIC/LITERATURE/GALLERY/GAME）是固定的领域模型，这里不新增分区；
 * 维度（题材/形式/长度…）与其下的子分类是运营元数据，全部在这里增改。
 *
 * 没有物理删除——后端只提供创建与更新，"下架"通过把 active 置为 false 完成，
 * 已有文章的分类关联因此得以保留（对应 catalogHint 的承诺）。
 *
 * 目录一次性拉全（含停用项，activeOnly=false），按分区在前端过滤。
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from '#imports'
import PageHeader from '../../content/common/PageHeader.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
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
} from '../../../features/content/api/content-taxonomy-admin'
import type {
  ContentTaxonomyDimension,
  ContentTaxonomyTerm,
  ContentType,
  TaxonomySelectionMode
} from '../../../features/content/api/content-taxonomy'

const { t } = useI18n()
const feedback = useFeedback()

const TYPES: ContentType[] = ['VIDEO', 'MUSIC', 'LITERATURE', 'GALLERY', 'GAME']
const DOMAIN_ICONS: Record<ContentType, string> = {
  VIDEO: 'i-lucide-video',
  MUSIC: 'i-lucide-music',
  LITERATURE: 'i-lucide-book-open',
  GALLERY: 'i-lucide-image',
  GAME: 'i-lucide-gamepad-2'
}

const dimensions = ref<ContentTaxonomyDimension[]>([])
const pending = ref(false)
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
  dimensions.value = []; pending.value = false; saving.value = false
  editingDimension.value = null; editingTerm.value = null
  Object.assign(dimensionForm, { key: '', nameZh: '', nameEn: '', description: '', selectionMode: 'MULTI', active: true, position: 0 })
  Object.assign(termForm, { key: '', nameZh: '', nameEn: '', description: '', parentId: '', active: true, position: 0 })
}, { flush: 'sync' })

const activeDomainIndex = computed(() => Math.max(0, TYPES.indexOf(activeDomain.value)))

const domainDimensions = computed(() =>
  dimensions.value
    .filter(dimension => dimension.articleType === activeDomain.value)
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
)

const termColumns = computed<AdminTableColumn[]>(() => [
  { key: 'name', label: t('admin.taxonomy.columns.name') },
  { key: 'key', label: t('admin.taxonomy.columns.key'), width: '10rem' },
  { key: 'parent', label: t('admin.taxonomy.columns.parent'), width: '9rem' },
  { key: 'position', label: t('admin.taxonomy.columns.position'), width: '5rem', align: 'right' },
  { key: 'status', label: t('admin.taxonomy.columns.status'), width: '6rem' },
  { key: 'actions', label: t('admin.taxonomy.columns.actions'), align: 'right', width: '6rem' }
])

/** md-tabs 只在 change 事件的 target 上暴露新下标，没有受控 value。 */
function onDomainChange(event: Event) {
  const index = (event.target as EventTarget & { activeTabIndex?: number }).activeTabIndex ?? 0
  activeDomain.value = TYPES[index] ?? 'VIDEO'
}

/** 子分类的父级显示名：顶级或在同维度里找到父项的中文名。 */
function parentName(dimension: ContentTaxonomyDimension, term: ContentTaxonomyTerm): string {
  if (!term.parentId) return t('admin.taxonomy.root')
  return dimension.terms.find(candidate => candidate.id === term.parentId)?.nameZh ?? t('admin.taxonomy.root')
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
    if (request.current()) dimensions.value = catalog.dimensions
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
      // 新建维度落到当前选中的分区。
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
function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}
function numberFromEvent(event: Event): number {
  const value = Number(valueFromEvent(event))
  return Number.isFinite(value) ? value : 0
}
function selectedFromEvent(event: Event): boolean {
  return (event.target as EventTarget & { selected?: boolean }).selected ?? false
}

onMounted(() => { void load() })
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div data-testid="admin-taxonomy-page" class="space-y-4">
    <PageHeader
      icon="i-lucide-tags"
      :title="t('admin.taxonomy.title')"
      :description="t('admin.taxonomy.description')"
    />

    <!-- 分区标签页：与其下分隔线贴合，故自成一块不参与外层 space-y -->
    <div>
      <md-tabs
        data-testid="admin-taxonomy-tabs"
        :active-tab-index="activeDomainIndex"
        :aria-label="t('admin.taxonomy.typeFilter')"
        @change="onDomainChange"
      >
        <md-secondary-tab
          v-for="type in TYPES"
          :key="type"
          :data-testid="`admin-taxonomy-tab-${type}`"
          :active="activeDomain === type"
        >
          <UIcon slot="icon" :name="DOMAIN_ICONS[type]" />
          {{ t(`admin.taxonomy.types.${type}`) }}
        </md-secondary-tab>
      </md-tabs>
      <md-divider />
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('admin.taxonomy.catalogHint') }}
      </p>
      <md-filled-button
        type="button"
        data-testid="admin-taxonomy-dimension-create"
        @click="openCreateDimension"
      >
        <UIcon slot="icon" name="i-lucide-plus" />
        {{ t('admin.taxonomy.newDimension') }}
      </md-filled-button>
    </div>

    <div v-if="pending" class="flex justify-center py-12">
      <md-circular-progress indeterminate :aria-label="t('admin.common.loading')" />
    </div>

    <p
      v-else-if="!domainDimensions.length"
      data-testid="admin-taxonomy-empty"
      class="rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] py-12 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]"
    >
      {{ t('admin.taxonomy.empty') }}
    </p>

    <div v-else class="space-y-8">
      <section
        v-for="dimension in domainDimensions"
        :key="dimension.id"
        data-testid="admin-taxonomy-dimension"
        class="space-y-2"
      >
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ dimension.nameZh }}</h3>
              <code class="rounded bg-[var(--md-sys-color-surface-container-high)] px-1.5 py-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ dimension.key }}</code>
              <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ dimension.selectionMode === 'SINGLE' ? t('admin.taxonomy.single') : t('admin.taxonomy.multi') }}
              </span>
              <span class="inline-flex items-center gap-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                <span
                  class="size-1.5 rounded-full"
                  :class="dimension.active ? 'bg-[var(--md-sys-color-primary)]' : 'bg-[var(--md-sys-color-outline)]'"
                />
                {{ dimension.active ? t('admin.taxonomy.active') : t('admin.taxonomy.inactive') }}
              </span>
            </div>
            <p v-if="dimension.nameEn || dimension.description" class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <span v-if="dimension.nameEn">{{ dimension.nameEn }}</span>
              <span v-if="dimension.nameEn && dimension.description"> · </span>
              <span v-if="dimension.description">{{ dimension.description }}</span>
            </p>
          </div>
          <div class="flex flex-none items-center gap-1">
            <md-text-button type="button" data-testid="admin-taxonomy-dimension-edit" @click="openEditDimension(dimension)">
              <UIcon slot="icon" name="i-lucide-pencil" />
              {{ t('admin.common.edit') }}
            </md-text-button>
            <md-outlined-button type="button" data-testid="admin-taxonomy-term-create" @click="openCreateTerm(dimension)">
              <UIcon slot="icon" name="i-lucide-plus" />
              {{ t('admin.taxonomy.addTerm') }}
            </md-outlined-button>
          </div>
        </div>

        <DataTable
          :columns="termColumns"
          :rows="dimension.terms"
          :empty-text="t('admin.taxonomy.noTerms')"
          :data-testid="`admin-taxonomy-terms-${dimension.id}`"
        >
          <template #cell-name="{ row }">
            <span class="font-medium text-[var(--md-sys-color-on-surface)]">{{ (row as ContentTaxonomyTerm).nameZh }}</span>
            <span class="ml-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ (row as ContentTaxonomyTerm).nameEn }}</span>
          </template>
          <template #cell-key="{ row }">
            <code class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ (row as ContentTaxonomyTerm).key }}</code>
          </template>
          <template #cell-parent="{ row }">
            <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ parentName(dimension, row as ContentTaxonomyTerm) }}</span>
          </template>
          <template #cell-position="{ row }">
            <span class="text-[var(--md-sys-color-on-surface-variant)]">{{ (row as ContentTaxonomyTerm).position }}</span>
          </template>
          <template #cell-status="{ row }">
            <span class="inline-flex items-center gap-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <span
                class="size-1.5 rounded-full"
                :class="(row as ContentTaxonomyTerm).active ? 'bg-[var(--md-sys-color-primary)]' : 'bg-[var(--md-sys-color-outline)]'"
              />
              {{ (row as ContentTaxonomyTerm).active ? t('admin.taxonomy.active') : t('admin.taxonomy.inactive') }}
            </span>
          </template>
          <template #cell-actions="{ row }">
            <md-text-button type="button" data-testid="admin-taxonomy-term-edit" @click="openEditTerm(dimension, row as ContentTaxonomyTerm)">
              {{ t('admin.common.edit') }}
            </md-text-button>
          </template>
        </DataTable>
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
      <p class="mb-3 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.taxonomy.newDimensionHint') }}</p>
      <div class="grid gap-4">
        <md-outlined-text-field
          class="w-full"
          data-testid="admin-taxonomy-dimension-key"
          :label="t('admin.taxonomy.key')"
          :value="dimensionForm.key"
          :disabled="editingDimension !== 'create'"
          maxlength="64"
          @input="dimensionForm.key = valueFromEvent($event).trim()"
        />
        <div class="grid grid-cols-2 gap-4">
          <md-outlined-text-field
            class="w-full"
            data-testid="admin-taxonomy-dimension-name-zh"
            :label="t('admin.taxonomy.nameZh')"
            :value="dimensionForm.nameZh"
            required
            maxlength="100"
            @input="dimensionForm.nameZh = valueFromEvent($event)"
          />
          <md-outlined-text-field
            class="w-full"
            :label="t('admin.taxonomy.nameEn')"
            :value="dimensionForm.nameEn"
            required
            maxlength="100"
            @input="dimensionForm.nameEn = valueFromEvent($event)"
          />
        </div>
        <md-outlined-text-field
          class="w-full"
          type="textarea"
          rows="2"
          :label="t('admin.taxonomy.descriptionField')"
          :value="dimensionForm.description"
          maxlength="1000"
          @input="dimensionForm.description = valueFromEvent($event)"
        />
        <div class="grid grid-cols-2 gap-4">
          <md-outlined-select
            class="w-full"
            data-testid="admin-taxonomy-dimension-mode"
            :label="t('admin.taxonomy.selectionMode')"
            :value="dimensionForm.selectionMode"
            @change="dimensionForm.selectionMode = valueFromEvent($event) === 'SINGLE' ? 'SINGLE' : 'MULTI'"
          >
            <md-select-option value="MULTI"><div slot="headline">{{ t('admin.taxonomy.multi') }}</div></md-select-option>
            <md-select-option value="SINGLE"><div slot="headline">{{ t('admin.taxonomy.single') }}</div></md-select-option>
          </md-outlined-select>
          <md-outlined-text-field
            class="w-full"
            type="number"
            :label="t('admin.taxonomy.position')"
            :value="String(dimensionForm.position)"
            min="0"
            max="1000000"
            @input="dimensionForm.position = numberFromEvent($event)"
          />
        </div>
        <label class="flex cursor-pointer items-center gap-3 text-sm">
          <md-switch :selected="dimensionForm.active" @change="dimensionForm.active = selectedFromEvent($event)" />
          {{ t('admin.taxonomy.active') }}
        </label>
      </div>

      <template #actions>
        <md-text-button type="button" @click="editingDimension = null">{{ t('admin.common.cancel') }}</md-text-button>
        <md-filled-button
          type="button"
          data-testid="admin-taxonomy-dimension-save"
          :disabled="saving || !dimensionForm.key.trim() || !dimensionForm.nameZh.trim() || !dimensionForm.nameEn.trim()"
          @click="saveDimension"
        >
          {{ t('admin.common.save') }}
        </md-filled-button>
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
      <div class="grid gap-4">
        <md-outlined-text-field
          class="w-full"
          data-testid="admin-taxonomy-term-key"
          :label="t('admin.taxonomy.key')"
          :value="termForm.key"
          :disabled="!!editingTerm?.term"
          maxlength="64"
          @input="termForm.key = valueFromEvent($event).trim()"
        />
        <div class="grid grid-cols-2 gap-4">
          <md-outlined-text-field
            class="w-full"
            data-testid="admin-taxonomy-term-name-zh"
            :label="t('admin.taxonomy.nameZh')"
            :value="termForm.nameZh"
            required
            maxlength="100"
            @input="termForm.nameZh = valueFromEvent($event)"
          />
          <md-outlined-text-field
            class="w-full"
            :label="t('admin.taxonomy.nameEn')"
            :value="termForm.nameEn"
            required
            maxlength="100"
            @input="termForm.nameEn = valueFromEvent($event)"
          />
        </div>
        <md-outlined-text-field
          class="w-full"
          type="textarea"
          rows="2"
          :label="t('admin.taxonomy.descriptionField')"
          :value="termForm.description"
          maxlength="1000"
          @input="termForm.description = valueFromEvent($event)"
        />
        <div class="grid grid-cols-2 gap-4">
          <md-outlined-select
            v-if="editingTerm"
            class="w-full"
            data-testid="admin-taxonomy-term-parent"
            :label="t('admin.taxonomy.parent')"
            :value="termForm.parentId"
            @change="termForm.parentId = valueFromEvent($event)"
          >
            <md-select-option value=""><div slot="headline">{{ t('admin.taxonomy.root') }}</div></md-select-option>
            <md-select-option
              v-for="option in parentOptions(editingTerm.dimension, editingTerm.term)"
              :key="option.id"
              :value="option.id"
            >
              <div slot="headline">{{ option.nameZh }}</div>
            </md-select-option>
          </md-outlined-select>
          <md-outlined-text-field
            class="w-full"
            type="number"
            :label="t('admin.taxonomy.position')"
            :value="String(termForm.position)"
            min="0"
            max="1000000"
            @input="termForm.position = numberFromEvent($event)"
          />
        </div>
        <label class="flex cursor-pointer items-center gap-3 text-sm">
          <md-switch :selected="termForm.active" @change="termForm.active = selectedFromEvent($event)" />
          {{ t('admin.taxonomy.active') }}
        </label>
      </div>

      <template #actions>
        <md-text-button type="button" @click="editingTerm = null">{{ t('admin.common.cancel') }}</md-text-button>
        <md-filled-button
          type="button"
          data-testid="admin-taxonomy-term-save"
          :disabled="saving || !termForm.key.trim() || !termForm.nameZh.trim() || !termForm.nameEn.trim()"
          @click="saveTerm"
        >
          {{ t('admin.common.save') }}
        </md-filled-button>
      </template>
    </ModalDialog>
  </div>
</template>
