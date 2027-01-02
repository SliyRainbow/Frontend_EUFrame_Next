<script setup lang="ts">
/**
 * 作品分类管理工作台（`/admin/content/taxonomy`）：
 * 采用一体式 MDUI 2 无边框色调折叠树表（Collapsible Tree-Table）：
 * - 顶层父行固定承载五大内容主分区（视频 / 音乐 / 文学 / 图集 / 游戏），支持折叠展开与行内直接「+ 添加子分类」；
 * - 下层缩进承载一级子分类与二级细分分类，支持折叠子级、行内「+ 添加子分类 / 编辑 / 启停 / 删除（仅无引用叶子节点）」。
 */
import { computed, defineAsyncComponent, onMounted, reactive, ref, watch } from 'vue'
import { useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../AdminListToolbar.vue'
import StatusBadge from '../../ui/StatusBadge.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import ConfirmDialog from '../../ui/ConfirmDialog.vue'
import IconButton from '../../ui/IconButton.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useAdminErrorHandler } from '../../../composables/admin/useAdminErrorHandler'
import {
  createAdminTaxonomyTerm,
  deleteAdminTaxonomyTerm,
  fetchAdminTaxonomy,
  updateAdminTaxonomyTerm
} from '../../../features/content/api/taxonomyAdmin'
import type { ContentTaxonomyTerm, ContentType } from '../../../features/content/api/taxonomy'
import { ApiError } from '../../../services/http'

const AdminIconPicker = defineAsyncComponent(() => import('../AdminIconPicker.vue'))

const CONTENT_TYPES: readonly ContentType[] = ['VIDEO', 'MUSIC', 'LITERATURE', 'GALLERY', 'GAME']

const PARTITION_ICONS: Record<ContentType, string> = {
  VIDEO: 'i-lucide-video',
  MUSIC: 'i-lucide-music',
  LITERATURE: 'i-lucide-book-open',
  GALLERY: 'i-lucide-images',
  GAME: 'i-lucide-gamepad-2'
}

type TypeFilterKey = 'ALL' | ContentType

type TreeTableRow
  = | {
    rowId: string
    kind: 'partition'
    articleType: ContentType
    termCount: number
    expanded: boolean
  }
  | {
    rowId: string
    kind: 'term'
    term: ContentTaxonomyTerm
    depth: 1 | 2
    childCount: number
    expanded: boolean
    parentName: string | null
  }

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const feedback = useFeedback()
const handleError = useAdminErrorHandler('admin.taxonomy.saveFailed')
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const { sessionKey } = useAuthSession()
const reads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)

function parseTypeFilter(raw: unknown): TypeFilterKey {
  const value = (Array.isArray(raw) ? raw[0] : raw)?.toUpperCase()
  return CONTENT_TYPES.includes(value as ContentType) ? (value as ContentType) : 'ALL'
}

const activeType = ref<TypeFilterKey>(parseTypeFilter(route.query.type))
const terms = ref<ContentTaxonomyTerm[]>([])
const pending = ref(false)
const loaded = ref(false)
const loadError = ref<string | null>(null)
const saving = ref(false)

/** 默认展开全部五大主分区与所有含子级的父分类，进入页面即可一目了然看到完整层级树 */
const collapsedPartitions = reactive(new Set<ContentType>())
const collapsedParentIds = reactive(new Set<string>())

const editingTerm = ref<{ term: ContentTaxonomyTerm | null } | null>(null)
const termForm = reactive({
  articleType: 'VIDEO' as ContentType,
  parentId: '',
  key: '',
  nameZh: '',
  nameEn: '',
  description: '',
  icon: '',
  position: 10,
  active: true
})

const deletingTerm = ref<ContentTaxonomyTerm | null>(null)

watch(sessionKey, () => {
  terms.value = []
  pending.value = false
  loaded.value = false
  loadError.value = null
  saving.value = false
  editingTerm.value = null
  deletingTerm.value = null
}, { flush: 'sync' })

watch(() => route.query.type, (raw) => {
  const resolved = parseTypeFilter(raw)
  if (resolved !== activeType.value) activeType.value = resolved
})

function displayName(term: ContentTaxonomyTerm): string {
  return locale.value.startsWith('zh') ? term.nameZh : (term.nameEn || term.nameZh)
}

const termsByPartition = computed(() => {
  const grouped = new Map<ContentType, ContentTaxonomyTerm[]>()
  for (const type of CONTENT_TYPES) grouped.set(type, [])
  for (const term of terms.value) {
    grouped.get(term.articleType)?.push(term)
  }
  return grouped
})

const childCountByTermId = computed(() => {
  const counts = new Map<string, number>()
  for (const term of terms.value) {
    if (term.parentId) counts.set(term.parentId, (counts.get(term.parentId) ?? 0) + 1)
  }
  return counts
})

const tabs = computed<AdminToolbarTab[]>(() => [
  { key: 'ALL', label: t('admin.taxonomy.allTypes'), badge: terms.value.length || undefined },
  ...CONTENT_TYPES.map(type => ({
    key: type,
    label: t(`admin.taxonomy.types.${type}`),
    badge: (termsByPartition.value.get(type)?.length ?? 0) || undefined
  }))
])

const visiblePartitions = computed<readonly ContentType[]>(() =>
  activeType.value === 'ALL' ? CONTENT_TYPES : [activeType.value]
)

function selectValue(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

const treeRows = computed<TreeTableRow[]>(() => {
  const rows: TreeTableRow[] = []

  for (const type of visiblePartitions.value) {
    const partitionTerms = [...(termsByPartition.value.get(type) ?? [])]
      .sort((a, b) => a.position - b.position || a.key.localeCompare(b.key))
    const byId = new Map(partitionTerms.map(item => [item.id, item]))
    const roots = partitionTerms.filter(item => !item.parentId || !byId.has(item.parentId))
    const childrenByParent = new Map<string, ContentTaxonomyTerm[]>()
    for (const item of partitionTerms) {
      if (item.parentId && byId.has(item.parentId)) {
        const list = childrenByParent.get(item.parentId) ?? []
        list.push(item)
        childrenByParent.set(item.parentId, list)
      }
    }

    const partitionExpanded = !collapsedPartitions.has(type)
    rows.push({
      rowId: `partition-${type}`,
      kind: 'partition',
      articleType: type,
      termCount: partitionTerms.length,
      expanded: partitionExpanded
    })

    if (!partitionExpanded) continue

    for (const root of roots) {
      const children = childrenByParent.get(root.id) ?? []
      const rootExpanded = !collapsedParentIds.has(root.id)
      rows.push({
        rowId: `term-${root.id}`,
        kind: 'term',
        term: root,
        depth: 1,
        childCount: children.length,
        expanded: rootExpanded,
        parentName: null
      })

      if (rootExpanded) {
        for (const child of children) {
          rows.push({
            rowId: `term-${child.id}`,
            kind: 'term',
            term: child,
            depth: 2,
            childCount: 0,
            expanded: false,
            parentName: displayName(root)
          })
        }
      }
    }
  }

  return rows
})

const allExpanded = computed(() => collapsedPartitions.size === 0 && collapsedParentIds.size === 0)

function toggleExpandAll() {
  if (allExpanded.value) {
    for (const type of visiblePartitions.value) collapsedPartitions.add(type)
  } else {
    collapsedPartitions.clear()
    collapsedParentIds.clear()
  }
}

function togglePartition(type: ContentType) {
  if (collapsedPartitions.has(type)) collapsedPartitions.delete(type)
  else collapsedPartitions.add(type)
}

function toggleParentTerm(id: string) {
  if (collapsedParentIds.has(id)) collapsedParentIds.delete(id)
  else collapsedParentIds.add(id)
}

function switchTypeTab(next: string) {
  const resolved = parseTypeFilter(next)
  activeType.value = resolved
  void router.replace({
    query: {
      ...route.query,
      type: resolved === 'ALL' ? undefined : resolved.toLowerCase()
    }
  })
}

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'name', label: t('admin.taxonomy.columns.name') },
  { key: 'key', label: t('admin.taxonomy.columns.key'), width: '10rem' },
  { key: 'position', label: t('admin.taxonomy.columns.position'), width: '6rem', align: 'right' },
  { key: 'status', label: t('admin.taxonomy.columns.status'), width: '7.5rem' },
  { key: 'actions', label: t('admin.taxonomy.columns.actions'), width: '19.5rem', align: 'right' }
])

const isParentSelectDisabled = computed(() => {
  const currentEditing = editingTerm.value?.term ?? null
  const hasChildren = Boolean(currentEditing && (childCountByTermId.value.get(currentEditing.id) ?? 0) > 0)
  return saving.value || hasChildren
})

const availableParentTerms = computed<ContentTaxonomyTerm[]>(() => {
  const currentEditing = editingTerm.value?.term ?? null
  if (currentEditing && (childCountByTermId.value.get(currentEditing.id) ?? 0) > 0) {
    return []
  }
  return (termsByPartition.value.get(termForm.articleType) ?? [])
    .filter(candidate =>
      candidate.parentId === null
      && candidate.id !== currentEditing?.id
      && (candidate.active || candidate.id === termForm.parentId))
    .sort((a, b) => a.position - b.position)
})

async function loadCatalog() {
  const request = reads.begin(true)
  pending.value = true
  loadError.value = null
  try {
    const catalog = await fetchAdminTaxonomy(undefined, { apiBase, signal: request.signal })
    if (!request.current()) return
    terms.value = catalog.terms ?? []
    loaded.value = true
  } catch (error) {
    if (request.current()) {
      if (error instanceof ApiError) error.silent = true
      loadError.value = error instanceof Error ? error.message : t('admin.taxonomy.loadFailed')
    }
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function openCreate(presetType?: ContentType, presetParentId = '') {
  const resolvedType = presetType ?? (activeType.value === 'ALL' ? 'VIDEO' : activeType.value)
  const siblings = (termsByPartition.value.get(resolvedType) ?? [])
    .filter(item => (item.parentId ?? '') === presetParentId)
  const nextPos = siblings.reduce((max, item) => Math.max(max, item.position), 0) + 10
  Object.assign(termForm, {
    articleType: resolvedType,
    parentId: presetParentId,
    key: '',
    nameZh: '',
    nameEn: '',
    description: '',
    icon: '',
    position: nextPos,
    active: true
  })
  editingTerm.value = { term: null }
}

function openEdit(term: ContentTaxonomyTerm) {
  Object.assign(termForm, {
    articleType: term.articleType,
    parentId: term.parentId ?? '',
    key: term.key,
    nameZh: term.nameZh,
    nameEn: term.nameEn,
    description: term.description ?? '',
    icon: term.icon ?? '',
    position: term.position,
    active: term.active
  })
  editingTerm.value = { term }
}

watch(() => termForm.articleType, (nextType) => {
  if (editingTerm.value?.term) return
  if (termForm.parentId) {
    const valid = (termsByPartition.value.get(nextType) ?? []).some(t => t.id === termForm.parentId && !t.parentId)
    if (!valid) termForm.parentId = ''
  }
})

async function submitTerm() {
  if (saving.value || !editingTerm.value) return
  const key = termForm.key.trim()
  const nameZh = termForm.nameZh.trim()
  const nameEn = termForm.nameEn.trim()
  if (!key || !nameZh || !nameEn) return

  const request = writes.begin()
  saving.value = true
  const payload = {
    key,
    nameZh,
    nameEn,
    description: termForm.description.trim() || null,
    icon: termForm.icon.trim() || null,
    parentId: termForm.parentId || null,
    active: termForm.active,
    position: Math.max(0, Number(termForm.position) || 0)
  }
  const existing = editingTerm.value.term
  try {
    if (existing) {
      await updateAdminTaxonomyTerm(existing.id, payload, { apiBase, signal: request.signal })
    } else {
      await createAdminTaxonomyTerm(termForm.articleType, payload, { apiBase, signal: request.signal })
    }
    if (!request.current()) return
    collapsedPartitions.delete(termForm.articleType)
    if (payload.parentId) collapsedParentIds.delete(payload.parentId)
    editingTerm.value = null
    feedback.success(t(existing ? 'admin.taxonomy.termSaved' : 'admin.taxonomy.termCreated'))
    await loadCatalog()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

async function toggleTermActive(term: ContentTaxonomyTerm) {
  if (saving.value) return
  const request = writes.begin()
  saving.value = true
  try {
    await updateAdminTaxonomyTerm(term.id, {
      key: term.key,
      nameZh: term.nameZh,
      nameEn: term.nameEn,
      description: term.description,
      icon: term.icon ?? null,
      parentId: term.parentId,
      active: !term.active,
      position: term.position
    }, { apiBase, signal: request.signal })
    if (!request.current()) return
    feedback.success(t('admin.taxonomy.termSaved'))
    await loadCatalog()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

async function confirmDeleteTerm() {
  const target = deletingTerm.value
  if (!target || saving.value) return
  const request = writes.begin()
  saving.value = true
  try {
    await deleteAdminTaxonomyTerm(target.id, { apiBase, signal: request.signal })
    if (!request.current()) return
    deletingTerm.value = null
    feedback.success(t('admin.taxonomy.termDeleted', { name: displayName(target) }))
    await loadCatalog()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

onMounted(() => {
  void loadCatalog()
})
</script>

<template>
  <section data-testid="admin-taxonomy" class="space-y-4 pb-8">
    <PageHeader
      icon="i-lucide-folder-tree"
      :title="t('admin.taxonomy.title')"
      :description="t('admin.taxonomy.description')"
    >
      <template #actions>
        <md-filled-button
          type="button"
          data-testid="admin-taxonomy-term-create"
          :disabled="pending || saving"
          @click="openCreate()"
        >
          <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
          {{ t('admin.taxonomy.addTerm') }}
        </md-filled-button>
      </template>
    </PageHeader>

    <div class="admin-table-card">
      <AdminListToolbar
        test-id="admin-taxonomy-toolbar"
        :tabs="tabs"
        :active-key="activeType"
        :tabs-label="t('admin.taxonomy.typeFilter')"
        :pending="pending"
        @update:active-key="switchTypeTab"
      >
        <template #extra>
          <md-text-button
            type="button"
            class="taxonomy-compact-btn"
            data-testid="admin-taxonomy-toggle-expand-all"
            @click="toggleExpandAll"
          >
            <UIcon slot="icon" :name="allExpanded ? 'i-lucide-chevrons-down-up' : 'i-lucide-chevrons-up-down'" class="size-4" />
            {{ allExpanded ? t('admin.taxonomy.collapseAll') : t('admin.taxonomy.expandAll') }}
          </md-text-button>
        </template>
      </AdminListToolbar>

      <LoadErrorState
        v-if="loadError && !loaded"
        compact
        :message="loadError"
        :pending="pending"
        @retry="loadCatalog"
      />

      <DataTable
        v-else
        data-testid="admin-taxonomy-terms-table"
        :columns="columns"
        :rows="treeRows"
        :row-key="row => row.rowId"
        :loading="pending && !loaded"
        :refreshing="pending && loaded"
        :empty-text="t('admin.taxonomy.noTermsInFilter')"
      >
        <template #cell-name="{ row }">
          <div
            v-if="row.kind === 'partition'"
            :data-testid="`admin-taxonomy-partition-${row.articleType}`"
            class="flex items-center gap-2.5 py-1"
          >
            <IconButton
              variant="standard"
              class="taxonomy-tree-toggle"
              :data-testid="`admin-taxonomy-toggle-partition-${row.articleType}`"
              :aria-expanded="row.expanded"
              :label="t(row.expanded ? 'admin.taxonomy.collapseGroup' : 'admin.taxonomy.expandGroup', { name: t(`admin.taxonomy.types.${row.articleType}`) })"
              @click="togglePartition(row.articleType)"
            >
              <UIcon
                name="i-lucide-chevron-right"
                aria-hidden="true"
                :class="['size-4 transition-transform duration-150', row.expanded ? 'rotate-90' : '']"
              />
            </IconButton>
            <span class="grid size-8 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
              <UIcon :name="PARTITION_ICONS[row.articleType as ContentType]" class="size-4" />
            </span>
            <span class="font-bold text-[var(--md-sys-color-on-surface)]">
              {{ t(`admin.taxonomy.types.${row.articleType}`) }}
            </span>
            <StatusBadge size="sm" tone="info" :label="t('admin.taxonomy.mainPartitionBadge')" />
            <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('admin.taxonomy.dimensionTermCount', { count: row.termCount }) }}
            </span>
          </div>

          <div
            v-else
            :data-testid="`admin-taxonomy-term-row-${row.term.id}`"
            class="flex min-w-0 items-center gap-2 py-0.5"
            :class="row.depth === 1 ? 'pl-8' : 'pl-16'"
          >
            <IconButton
              v-if="row.depth === 1 && row.childCount > 0"
              variant="standard"
              size="compact"
              class="taxonomy-tree-toggle taxonomy-tree-toggle--sm"
              :data-testid="`admin-taxonomy-toggle-term-${row.term.id}`"
              :aria-expanded="row.expanded"
              :label="t(row.expanded ? 'admin.taxonomy.collapseGroup' : 'admin.taxonomy.expandGroup', { name: row.term.nameZh || row.term.nameEn })"
              @click="toggleParentTerm(row.term.id)"
            >
              <UIcon
                name="i-lucide-chevron-right"
                aria-hidden="true"
                :class="['size-3.5 transition-transform duration-150', row.expanded ? 'rotate-90' : '']"
              />
            </IconButton>
            <span
              v-else
              aria-hidden="true"
              class="shrink-0 font-mono text-xs text-[var(--ef-text-muted)]"
            >└─</span>

            <span
              v-if="row.term.icon"
              class="grid size-7 shrink-0 place-items-center rounded-lg bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-primary)]"
            >
              <UIcon :name="row.term.icon" class="size-3.5" />
            </span>

            <div class="min-w-0">
              <div class="flex flex-wrap items-baseline gap-1.5">
                <span class="truncate font-semibold text-[var(--md-sys-color-on-surface)]">
                  {{ row.term.nameZh }}
                </span>
                <span class="truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ row.term.nameEn }}
                </span>
              </div>
              <p v-if="row.term.description" class="m-0 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]/80">
                {{ row.term.description }}
              </p>
            </div>
          </div>
        </template>

        <template #cell-key="{ row }">
          <span v-if="row.kind === 'partition'" class="font-mono text-xs uppercase text-[var(--ef-text-muted)]">
            {{ row.articleType }}
          </span>
          <code v-else class="rounded-md bg-[var(--md-sys-color-surface-container)] px-2 py-0.5 font-mono text-xs text-[var(--md-sys-color-on-surface)]">
            {{ row.term.key }}
          </code>
        </template>

        <template #cell-position="{ row }">
          <span v-if="row.kind === 'partition'" class="text-xs text-[var(--ef-text-muted)]">—</span>
          <span v-else class="font-mono text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
            {{ row.term.position }}
          </span>
        </template>

        <template #cell-status="{ row }">
          <span v-if="row.kind === 'partition'" class="text-xs text-[var(--ef-text-muted)]">—</span>
          <StatusBadge
            v-else
            size="sm"
            :tone="row.term.active ? 'success' : 'neutral'"
            :label="row.term.active ? t('admin.taxonomy.active') : t('admin.taxonomy.inactive')"
          />
        </template>

        <template #cell-actions="{ row }">
          <div v-if="row.kind === 'partition'" class="taxonomy-row-actions">
            <md-filled-tonal-button
              type="button"
              class="taxonomy-compact-tonal"
              :data-testid="`admin-taxonomy-add-under-partition-${row.articleType}`"
              :disabled="saving"
              @click="openCreate(row.articleType, '')"
            >
              <UIcon slot="icon" name="i-lucide-plus" class="size-3.5" />
              {{ t('admin.taxonomy.addChildTerm') }}
            </md-filled-tonal-button>
          </div>

          <div v-else class="taxonomy-row-actions">
            <md-text-button
              v-if="row.depth === 1"
              type="button"
              :data-testid="`admin-taxonomy-add-child-${row.term.id}`"
              :disabled="saving || !row.term.active || undefined"
              @click="openCreate(row.term.articleType, row.term.id)"
            >
              {{ t('admin.taxonomy.addChildTerm') }}
            </md-text-button>
            <md-text-button
              type="button"
              :data-testid="`admin-taxonomy-edit-${row.term.id}`"
              :disabled="saving"
              @click="openEdit(row.term)"
            >
              {{ t('admin.common.edit') }}
            </md-text-button>
            <md-text-button
              type="button"
              :data-testid="`admin-taxonomy-toggle-active-${row.term.id}`"
              :disabled="saving"
              @click="toggleTermActive(row.term)"
            >
              {{ row.term.active ? t('admin.taxonomy.inactive') : t('admin.taxonomy.active') }}
            </md-text-button>
            <md-text-button
              type="button"
              class="ui-danger-action-text"
              :data-testid="`admin-taxonomy-delete-${row.term.id}`"
              :disabled="saving || row.childCount > 0 || undefined"
              @click="deletingTerm = row.term"
            >
              {{ t('admin.taxonomy.deleteTerm') }}
            </md-text-button>
          </div>
        </template>
      </DataTable>
    </div>

    <ModalDialog
      :open="editingTerm !== null"
      icon="i-lucide-folder-tree"
      :title="editingTerm?.term ? t('admin.taxonomy.editTerm') : t('admin.taxonomy.addTerm')"
      max-width="32rem"
      data-testid="admin-taxonomy-term-dialog"
      @close="!saving && (editingTerm = null)"
    >
      <form id="admin-taxonomy-term-form" class="ui-dialog-form" @submit.prevent="submitTerm">
        <div class="grid gap-3 sm:grid-cols-2">
          <md-outlined-select
            class="w-full"
            menu-positioning="fixed"
            data-testid="admin-taxonomy-term-type"
            :label="t('admin.taxonomy.typeFilter')"
            :value="termForm.articleType"
            :disabled="Boolean(editingTerm?.term) || saving || undefined"
            @change="termForm.articleType = selectValue($event) as ContentType"
          >
            <md-select-option v-for="type in CONTENT_TYPES" :key="type" :value="type">
              <div slot="headline">
                {{ t(`admin.taxonomy.types.${type}`) }}
              </div>
            </md-select-option>
          </md-outlined-select>

          <md-outlined-select
            class="w-full"
            menu-positioning="fixed"
            data-testid="admin-taxonomy-term-parent"
            :label="t('admin.taxonomy.parent')"
            :value="termForm.parentId"
            :disabled="isParentSelectDisabled || undefined"
            @change="termForm.parentId = selectValue($event)"
          >
            <md-select-option value="">
              <div slot="headline">
                {{ t('admin.taxonomy.root') }}
              </div>
            </md-select-option>
            <md-select-option v-for="candidate in availableParentTerms" :key="candidate.id" :value="candidate.id">
              <div slot="headline">
                {{ displayName(candidate) }}
              </div>
            </md-select-option>
          </md-outlined-select>
        </div>

        <AdminIconPicker
          v-model="termForm.icon"
          :label="t('admin.taxonomy.icon')"
          :fallback-icon="PARTITION_ICONS[termForm.articleType]"
          :disabled="saving"
          test-id="admin-taxonomy-term-icon"
        />

        <div class="grid gap-3 sm:grid-cols-2">
          <div class="ui-dialog-field-group">
            <label class="ui-dialog-field-label" for="taxonomy-term-key">{{ t('admin.taxonomy.key') }}</label>
            <div class="ui-dialog-field">
              <input
                id="taxonomy-term-key"
                v-model="termForm.key"
                data-testid="admin-taxonomy-term-key"
                type="text"
                required
                maxlength="64"
                placeholder="e.g. animation"
                class="ui-dialog-field__input font-mono"
              >
            </div>
          </div>

          <div class="ui-dialog-field-group">
            <label class="ui-dialog-field-label" for="taxonomy-term-pos">{{ t('admin.taxonomy.position') }}</label>
            <div class="ui-dialog-field">
              <input
                id="taxonomy-term-pos"
                v-model.number="termForm.position"
                data-testid="admin-taxonomy-term-position"
                type="number"
                min="0"
                max="1000000"
                class="ui-dialog-field__input"
              >
            </div>
          </div>
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <div class="ui-dialog-field-group">
            <label class="ui-dialog-field-label" for="taxonomy-term-zh">{{ t('admin.taxonomy.nameZh') }}</label>
            <div class="ui-dialog-field">
              <input
                id="taxonomy-term-zh"
                v-model="termForm.nameZh"
                data-testid="admin-taxonomy-term-name-zh"
                type="text"
                required
                maxlength="100"
                class="ui-dialog-field__input"
              >
            </div>
          </div>

          <div class="ui-dialog-field-group">
            <label class="ui-dialog-field-label" for="taxonomy-term-en">{{ t('admin.taxonomy.nameEn') }}</label>
            <div class="ui-dialog-field">
              <input
                id="taxonomy-term-en"
                v-model="termForm.nameEn"
                data-testid="admin-taxonomy-term-name-en"
                type="text"
                required
                maxlength="100"
                class="ui-dialog-field__input"
              >
            </div>
          </div>
        </div>

        <div class="ui-dialog-field-group">
          <label class="ui-dialog-field-label" for="taxonomy-term-desc">{{ t('admin.taxonomy.descriptionField') }}</label>
          <div class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              id="taxonomy-term-desc"
              v-model="termForm.description"
              data-testid="admin-taxonomy-term-description"
              rows="2"
              maxlength="1000"
              class="ui-dialog-field__input"
            />
          </div>
        </div>

        <label class="inline-flex cursor-pointer items-center gap-2 pt-1 text-sm text-[var(--md-sys-color-on-surface)]">
          <md-checkbox
            data-testid="admin-taxonomy-term-active"
            :checked="termForm.active || undefined"
            @change="termForm.active = !termForm.active"
          />
          <span>{{ t('admin.taxonomy.active') }}</span>
        </label>
      </form>

      <template #actions>
        <button
          type="button"
          class="ui-dialog-btn ui-dialog-btn--text"
          :disabled="saving"
          @click="editingTerm = null"
        >
          {{ t('admin.common.cancel') }}
        </button>
        <button
          type="button"
          data-testid="admin-taxonomy-term-save"
          class="ui-dialog-btn ui-dialog-btn--primary"
          :disabled="saving || !termForm.key.trim() || !termForm.nameZh.trim() || !termForm.nameEn.trim()"
          @click="submitTerm"
        >
          {{ t('admin.common.save') }}
        </button>
      </template>
    </ModalDialog>

    <ConfirmDialog
      :open="deletingTerm !== null"
      confirm-test-id="confirm-dialog-confirm"
      :title="t('admin.taxonomy.deleteTermTitle')"
      :message="t('admin.taxonomy.deleteTermConfirm', { name: deletingTerm ? displayName(deletingTerm) : '' })"
      :confirm-label="t('admin.taxonomy.deleteTerm')"
      tone="danger"
      @close="deletingTerm = null"
      @confirm="confirmDeleteTerm"
    />
  </section>
</template>

<style scoped>
.taxonomy-row-actions {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  white-space: nowrap;
  --md-text-button-container-height: 32px;
  --md-text-button-leading-space: 10px;
  --md-text-button-trailing-space: 10px;
}

.taxonomy-compact-tonal {
  --md-filled-tonal-button-container-height: 30px;
  --md-filled-tonal-button-leading-space: 12px;
  --md-filled-tonal-button-trailing-space: 12px;
  --md-filled-tonal-button-with-leading-icon-leading-space: 10px;
  --md-filled-tonal-button-with-leading-icon-trailing-space: 12px;
}

.taxonomy-compact-btn {
  --md-text-button-container-height: 32px;
  --md-text-button-leading-space: 10px;
  --md-text-button-trailing-space: 10px;
}

.taxonomy-tree-toggle {
  min-width: 28px;
  min-height: 28px;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
}

.taxonomy-tree-toggle--sm {
  min-width: 24px;
  min-height: 24px;
  width: 24px;
  height: 24px;
}
</style>
