<script setup lang="ts">
/**
 * 社区论坛 · 论坛版块一体式折叠树表面板（`/admin/forum/boards`）：
 * 对齐「作品分类（`AdminContentTaxonomy.vue`）」与主流论坛后台节点树（XenForo Node Tree）设计：
 * - 顶层父行承载「版块分类」，支持折叠展开、行内直接「+ 添加版块」、分类编辑与删除；
 * - 下层缩进承载归属该分类的「论坛版块」（未绑定分类的版块自动归入底部「未分类」分组兜底）；
 * - 版块弹窗内置可视化图标选择器 `AdminIconPicker` 与 Material Web `md-outlined-select` 下拉菜单。
 */
import { computed, defineAsyncComponent, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import IconButton from '../../ui/IconButton.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../AdminListToolbar.vue'
import StatusBadge from '../../ui/StatusBadge.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useAdminErrorHandler } from '../../../composables/admin/useAdminErrorHandler'
import {
  createAdminForumBoard,
  createAdminForumBoardCategory,
  deleteAdminForumBoardCategory,
  fetchAdminForumBoardCategories,
  fetchAdminForumBoards,
  updateAdminForumBoard,
  updateAdminForumBoardCategory,
  type AdminForumBoard,
  type AdminForumBoardCategory,
  type AdminForumPostAccess,
  type AdminForumViewAccess
} from '../../../features/forum/api/admin'

const AdminIconPicker = defineAsyncComponent(() => import('../AdminIconPicker.vue'))
const AdminForumModeratorsDialog = defineAsyncComponent(() => import('./AdminForumModeratorsDialog.vue'))

const VIEW_ACCESS: readonly AdminForumViewAccess[] = ['PUBLIC', 'SIGNIN', 'VIP']
const POST_ACCESS: readonly AdminForumPostAccess[] = ['ALL', 'SIGNIN', 'VIP', 'MODERATOR']
const UNCATEGORIZED_KEY = '__UNCATEGORIZED__'

type ForumTreeRow
  = | {
    rowId: string
    kind: 'category'
    category: AdminForumBoardCategory
    boardCount: number
    expanded: boolean
  }
  | {
    rowId: string
    kind: 'uncategorized'
    boardCount: number
    expanded: boolean
  }
  | {
    rowId: string
    kind: 'board'
    board: AdminForumBoard
    indented: boolean
  }

const { t } = useI18n()
const feedback = useFeedback()
const handleError = useAdminErrorHandler()
const { isAdministrator, sessionKey } = useAuthSession()
const reads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)

const rows = ref<AdminForumBoard[]>([])
const categories = ref<AdminForumBoardCategory[]>([])
const activeCategoryTab = ref<string>('ALL')
const collapsedKeys = reactive(new Set<string>())

const pending = ref(false)
const loadFailed = ref(false)
const saving = ref(false)

const editingBoard = ref<'create' | AdminForumBoard | null>(null)
const editingCategory = ref<'create' | AdminForumBoardCategory | null>(null)
const removingCategory = ref<AdminForumBoardCategory | null>(null)
const managingModerators = ref<AdminForumBoard | null>(null)
const moderatorsMounted = ref(false)

watch(managingModerators, (board) => {
  if (board !== null) moderatorsMounted.value = true
}, { flush: 'sync' })

const boardForm = reactive({
  slug: '',
  name: '',
  description: '',
  icon: '',
  sort: 0,
  status: 'ACTIVE' as 'ACTIVE' | 'HIDDEN',
  categoryId: '',
  viewAccess: 'PUBLIC' as AdminForumViewAccess,
  postAccess: 'SIGNIN' as AdminForumPostAccess
})

const categoryForm = reactive({
  slug: '',
  name: '',
  sort: 0
})

watch(sessionKey, () => {
  rows.value = []
  categories.value = []
  activeCategoryTab.value = 'ALL'
  collapsedKeys.clear()
  pending.value = false
  loadFailed.value = false
  saving.value = false
  editingBoard.value = null
  editingCategory.value = null
  removingCategory.value = null
  managingModerators.value = null
  moderatorsMounted.value = false
  Object.assign(boardForm, {
    slug: '', name: '', description: '', icon: '', sort: 0, status: 'ACTIVE',
    categoryId: '', viewAccess: 'PUBLIC', postAccess: 'SIGNIN'
  })
  Object.assign(categoryForm, { slug: '', name: '', sort: 0 })
}, { flush: 'sync' })

const sortedCategories = computed(() =>
  [...categories.value].sort((a, b) => a.sort - b.sort || a.slug.localeCompare(b.slug))
)

const categoryIds = computed(() => new Set(sortedCategories.value.map(cat => cat.id)))

const boardsByCategory = computed(() => {
  const grouped = new Map<string, AdminForumBoard[]>()
  for (const cat of sortedCategories.value) grouped.set(cat.id, [])
  const uncategorized: AdminForumBoard[] = []
  const orderedBoards = [...rows.value].sort((a, b) => a.sort - b.sort || a.slug.localeCompare(b.slug))

  for (const board of orderedBoards) {
    if (board.categoryId && categoryIds.value.has(board.categoryId)) {
      grouped.get(board.categoryId)!.push(board)
    } else {
      uncategorized.push(board)
    }
  }
  return { grouped, uncategorized }
})

const tabs = computed<AdminToolbarTab[]>(() => {
  const list: AdminToolbarTab[] = [
    {
      key: 'ALL',
      label: t('admin.forum.boards.allCategories'),
      badge: rows.value.length || undefined
    },
    ...sortedCategories.value.map(cat => ({
      key: cat.id,
      label: cat.name,
      badge: (boardsByCategory.value.grouped.get(cat.id)?.length ?? 0) || undefined
    }))
  ]
  if (boardsByCategory.value.uncategorized.length > 0 && sortedCategories.value.length > 0) {
    list.push({
      key: UNCATEGORIZED_KEY,
      label: t('admin.forum.boards.uncategorized'),
      badge: boardsByCategory.value.uncategorized.length
    })
  }
  return list
})

const expandableGroupKeys = computed<string[]>(() => {
  if (activeCategoryTab.value === UNCATEGORIZED_KEY) {
    return boardsByCategory.value.uncategorized.length > 0 ? [UNCATEGORIZED_KEY] : []
  }
  if (activeCategoryTab.value !== 'ALL') {
    return categoryIds.value.has(activeCategoryTab.value) ? [activeCategoryTab.value] : []
  }
  const keys = sortedCategories.value.map(cat => cat.id)
  if (boardsByCategory.value.uncategorized.length > 0 && sortedCategories.value.length > 0) {
    keys.push(UNCATEGORIZED_KEY)
  }
  return keys
})

const allExpanded = computed(() =>
  expandableGroupKeys.value.every(key => !collapsedKeys.has(key))
)

const treeRows = computed<ForumTreeRow[]>(() => {
  const result: ForumTreeRow[] = []
  const { grouped, uncategorized } = boardsByCategory.value

  // 尚未建立任何版块分类时，直接平铺展示版块列表，保持零配置开箱清爽
  if (sortedCategories.value.length === 0) {
    for (const board of uncategorized) {
      result.push({
        rowId: `board-${board.id}`,
        kind: 'board',
        board,
        indented: false
      })
    }
    return result
  }

  const visibleCats = activeCategoryTab.value === 'ALL'
    ? sortedCategories.value
    : sortedCategories.value.filter(cat => cat.id === activeCategoryTab.value)

  for (const cat of visibleCats) {
    const catBoards = grouped.get(cat.id) ?? []
    const expanded = !collapsedKeys.has(cat.id)
    result.push({
      rowId: `category-${cat.id}`,
      kind: 'category',
      category: cat,
      boardCount: catBoards.length,
      expanded
    })
    if (expanded) {
      for (const board of catBoards) {
        result.push({
          rowId: `board-${board.id}`,
          kind: 'board',
          board,
          indented: true
        })
      }
    }
  }

  const showUncategorized
    = uncategorized.length > 0
      && (activeCategoryTab.value === 'ALL' || activeCategoryTab.value === UNCATEGORIZED_KEY)

  if (showUncategorized) {
    const expanded = !collapsedKeys.has(UNCATEGORIZED_KEY)
    result.push({
      rowId: 'category-uncategorized',
      kind: 'uncategorized',
      boardCount: uncategorized.length,
      expanded
    })
    if (expanded) {
      for (const board of uncategorized) {
        result.push({
          rowId: `board-${board.id}`,
          kind: 'board',
          board,
          indented: true
        })
      }
    }
  }

  return result
})

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'board', label: t('admin.forum.boards.columns.board') },
  { key: 'slug', label: t('admin.forum.boards.columns.slug'), width: '7.5rem' },
  { key: 'sort', label: t('admin.forum.boards.columns.sort'), width: '4rem', align: 'right' },
  { key: 'status', label: t('admin.forum.boards.columns.status'), width: '9rem' },
  { key: 'stats', label: t('admin.forum.boards.columns.stats'), width: '9.5rem' },
  { key: 'actions', label: t('admin.forum.boards.columns.actions'), align: 'right', width: '13rem' }
])

function toggleGroup(key: string) {
  if (collapsedKeys.has(key)) collapsedKeys.delete(key)
  else collapsedKeys.add(key)
}

function toggleExpandAll() {
  if (allExpanded.value) {
    for (const key of expandableGroupKeys.value) collapsedKeys.add(key)
  } else {
    for (const key of expandableGroupKeys.value) collapsedKeys.delete(key)
  }
}

function selectValue(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function toBoardPayload() {
  return {
    name: boardForm.name,
    description: boardForm.description,
    icon: boardForm.icon.trim(),
    sort: boardForm.sort,
    status: boardForm.status,
    categoryId: boardForm.categoryId || null,
    viewAccess: boardForm.viewAccess,
    postAccess: boardForm.postAccess
  }
}

async function load() {
  const request = reads.begin(true)
  pending.value = true
  loadFailed.value = false
  try {
    const [boards, cats] = await Promise.all([
      fetchAdminForumBoards({ signal: request.signal }),
      fetchAdminForumBoardCategories({ signal: request.signal })
    ])
    if (!request.current()) return
    rows.value = boards
    categories.value = cats
    if (
      activeCategoryTab.value !== 'ALL'
      && activeCategoryTab.value !== UNCATEGORIZED_KEY
      && !cats.some(cat => cat.id === activeCategoryTab.value)
    ) {
      activeCategoryTab.value = 'ALL'
    }
  } catch (error) {
    if (request.current()) {
      loadFailed.value = true
      handleError(error)
    }
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function openCreateBoard(presetCategoryId?: string) {
  const resolvedCategoryId = presetCategoryId !== undefined
    ? presetCategoryId
    : (activeCategoryTab.value !== 'ALL' && activeCategoryTab.value !== UNCATEGORIZED_KEY ? activeCategoryTab.value : '')
  const siblings = resolvedCategoryId
    ? (boardsByCategory.value.grouped.get(resolvedCategoryId) ?? [])
    : boardsByCategory.value.uncategorized
  const nextSort = siblings.reduce((max, item) => Math.max(max, item.sort), 0) + 10
  editingBoard.value = 'create'
  Object.assign(boardForm, {
    slug: '',
    name: '',
    description: '',
    icon: '',
    sort: nextSort,
    status: 'ACTIVE',
    categoryId: resolvedCategoryId,
    viewAccess: 'PUBLIC',
    postAccess: 'SIGNIN'
  })
}

function openEditBoard(board: AdminForumBoard) {
  editingBoard.value = board
  Object.assign(boardForm, {
    slug: board.slug,
    name: board.name,
    description: board.description,
    icon: board.icon ?? '',
    sort: board.sort,
    status: board.status,
    categoryId: board.categoryId ?? '',
    viewAccess: board.viewAccess,
    postAccess: board.postAccess
  })
}

async function saveBoard() {
  if (saving.value || !editingBoard.value) return
  const request = writes.begin()
  const target = editingBoard.value
  saving.value = true
  try {
    if (target === 'create') {
      await createAdminForumBoard({ ...toBoardPayload(), slug: boardForm.slug }, { signal: request.signal })
      if (!request.current()) return
      feedback.success(t('admin.forum.boards.createSuccess'))
    } else {
      await updateAdminForumBoard(target.id, toBoardPayload(), { signal: request.signal })
      if (!request.current()) return
      feedback.success(t('admin.forum.boards.updateSuccess'))
    }
    if (boardForm.categoryId) collapsedKeys.delete(boardForm.categoryId)
    else collapsedKeys.delete(UNCATEGORIZED_KEY)
    if (editingBoard.value === target) editingBoard.value = null
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

function openCreateCategory() {
  editingCategory.value = 'create'
  const nextSort = sortedCategories.value.reduce((max, item) => Math.max(max, item.sort), 0) + 10
  Object.assign(categoryForm, { slug: '', name: '', sort: nextSort })
}

function openEditCategory(category: AdminForumBoardCategory) {
  editingCategory.value = category
  Object.assign(categoryForm, {
    slug: category.slug,
    name: category.name,
    sort: category.sort
  })
}

async function saveCategory() {
  if (saving.value || !editingCategory.value) return
  const request = writes.begin()
  const target = editingCategory.value
  saving.value = true
  try {
    if (target === 'create') {
      await createAdminForumBoardCategory(
        { slug: categoryForm.slug, name: categoryForm.name, sort: categoryForm.sort },
        { signal: request.signal }
      )
      if (!request.current()) return
      feedback.success(t('admin.forum.categories.createSuccess'))
    } else {
      await updateAdminForumBoardCategory(
        target.id,
        { name: categoryForm.name, sort: categoryForm.sort },
        { signal: request.signal }
      )
      if (!request.current()) return
      feedback.success(t('admin.forum.categories.updateSuccess'))
    }
    if (editingCategory.value === target) editingCategory.value = null
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

async function confirmRemoveCategory() {
  const target = removingCategory.value
  if (!target || saving.value) return
  const request = writes.begin()
  saving.value = true
  try {
    await deleteAdminForumBoardCategory(target.id, { signal: request.signal })
    if (!request.current()) return
    feedback.success(t('admin.forum.categories.deleteSuccess'))
    collapsedKeys.delete(target.id)
    if (removingCategory.value === target) removingCategory.value = null
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

onMounted(() => { void load() })
</script>

<template>
  <section data-testid="admin-forum-boards-page" class="space-y-4 pb-8">
    <PageHeader
      icon="i-lucide-folder-tree"
      :title="t('admin.nav.items.forumBoards')"
      :description="t('admin.forum.boardsDescription')"
    >
      <template #actions>
        <md-filled-tonal-button
          type="button"
          data-testid="admin-forum-category-create"
          :disabled="pending || saving || undefined"
          @click="openCreateCategory"
        >
          <UIcon slot="icon" name="i-lucide-folder-plus" class="size-4" />
          {{ t('admin.forum.categories.create') }}
        </md-filled-tonal-button>
        <md-filled-button
          type="button"
          data-testid="admin-forum-board-create"
          :disabled="pending || saving || undefined"
          @click="openCreateBoard()"
        >
          <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
          {{ t('admin.forum.boards.create') }}
        </md-filled-button>
      </template>
    </PageHeader>

    <div class="admin-table-card">
      <AdminListToolbar
        test-id="admin-forum-boards-toolbar"
        :tabs="tabs"
        :active-key="activeCategoryTab"
        :tabs-label="t('admin.nav.items.forumBoards')"
        :pending="pending"
        @update:active-key="activeCategoryTab = $event"
      >
        <template v-if="expandableGroupKeys.length > 0" #extra>
          <md-text-button
            type="button"
            class="board-compact-btn"
            data-testid="admin-forum-boards-toggle-expand-all"
            @click="toggleExpandAll"
          >
            <UIcon slot="icon" :name="allExpanded ? 'i-lucide-chevrons-down-up' : 'i-lucide-chevrons-up-down'" class="size-4" />
            {{ allExpanded ? t('admin.forum.boards.collapseAll') : t('admin.forum.boards.expandAll') }}
          </md-text-button>
        </template>
      </AdminListToolbar>

      <LoadErrorState
        v-if="loadFailed && !rows.length && !categories.length"
        compact
        :message="t('admin.common.operationFailed')"
        :pending="pending"
        @retry="load"
      />

      <DataTable
        v-else
        :columns="columns"
        :rows="treeRows"
        :row-key="row => row.rowId"
        :loading="pending && !rows.length && !categories.length"
        :refreshing="pending && (rows.length > 0 || categories.length > 0)"
        :empty-text="t('admin.forum.boards.empty')"
        data-testid="admin-forum-boards-table"
      >
        <template #cell-board="{ row }">
          <div
            v-if="row.kind === 'category'"
            :data-testid="`admin-forum-category-row-${row.category.id}`"
            class="flex items-center gap-2.5 py-1"
          >
            <IconButton
              variant="standard"
              class="board-tree-toggle"
              :data-testid="`admin-forum-toggle-category-${row.category.id}`"
              :aria-expanded="row.expanded"
              :label="t(row.expanded ? 'admin.forum.boards.collapseCategory' : 'admin.forum.boards.expandCategory', { name: row.category.name })"
              @click="toggleGroup(row.category.id)"
            >
              <UIcon
                name="i-lucide-chevron-right"
                aria-hidden="true"
                :class="['size-4 transition-transform duration-150', row.expanded ? 'rotate-90' : '']"
              />
            </IconButton>
            <span class="grid size-8 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
              <UIcon :name="row.expanded ? 'i-lucide-folder-open' : 'i-lucide-folder'" class="size-4" />
            </span>
            <span class="shrink-0 whitespace-nowrap font-bold text-[var(--md-sys-color-on-surface)]">
              {{ row.category.name }}
            </span>
            <StatusBadge size="sm" tone="info" :label="t('admin.forum.boards.categoryBadge')" />
            <span class="shrink-0 whitespace-nowrap text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('admin.forum.boards.boardsCount', { count: row.boardCount }) }}
            </span>
          </div>

          <div
            v-else-if="row.kind === 'uncategorized'"
            data-testid="admin-forum-category-row-uncategorized"
            class="flex items-center gap-2.5 py-1"
          >
            <IconButton
              variant="standard"
              class="board-tree-toggle"
              data-testid="admin-forum-toggle-category-uncategorized"
              :aria-expanded="row.expanded"
              :label="t(row.expanded ? 'admin.forum.boards.collapseCategory' : 'admin.forum.boards.expandCategory', { name: t('admin.forum.boards.uncategorized') })"
              @click="toggleGroup(UNCATEGORIZED_KEY)"
            >
              <UIcon
                name="i-lucide-chevron-right"
                aria-hidden="true"
                :class="['size-4 transition-transform duration-150', row.expanded ? 'rotate-90' : '']"
              />
            </IconButton>
            <span class="grid size-8 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]">
              <UIcon name="i-lucide-inbox" class="size-4" />
            </span>
            <span class="shrink-0 whitespace-nowrap font-bold text-[var(--md-sys-color-on-surface)]">
              {{ t('admin.forum.boards.uncategorized') }}
            </span>
            <span class="shrink-0 whitespace-nowrap text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('admin.forum.boards.boardsCount', { count: row.boardCount }) }}
            </span>
          </div>

          <div
            v-else
            :data-testid="`admin-forum-board-row-${row.board.id}`"
            class="flex min-w-0 items-center gap-2 py-0.5"
            :class="row.indented ? 'pl-8' : ''"
          >
            <span
              v-if="row.indented"
              aria-hidden="true"
              class="shrink-0 font-mono text-xs text-[var(--ef-text-muted)]"
            >└─</span>
            <span class="grid size-7 shrink-0 place-items-center rounded-lg bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-primary)]">
              <UIcon :name="row.board.icon || 'i-lucide-message-square'" class="size-3.5" />
            </span>
            <div class="min-w-0">
              <p class="truncate font-semibold text-[var(--md-sys-color-on-surface)]">
                {{ row.board.name }}
              </p>
              <p v-if="row.board.description" class="truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ row.board.description }}
              </p>
            </div>
          </div>
        </template>

        <template #cell-slug="{ row }">
          <code
            v-if="row.kind === 'category'"
            class="font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]"
          >{{ row.category.slug }}</code>
          <span v-else-if="row.kind === 'uncategorized'" class="text-xs text-[var(--ef-text-muted)]">—</span>
          <code
            v-else
            class="rounded-md bg-[var(--md-sys-color-surface-container)] px-2 py-0.5 font-mono text-xs text-[var(--md-sys-color-on-surface)]"
          >{{ row.board.slug }}</code>
        </template>

        <template #cell-sort="{ row }">
          <span v-if="row.kind === 'category'" class="font-mono text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
            {{ row.category.sort }}
          </span>
          <span v-else-if="row.kind === 'uncategorized'" class="text-xs text-[var(--ef-text-muted)]">—</span>
          <span v-else class="font-mono text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
            {{ row.board.sort }}
          </span>
        </template>

        <template #cell-status="{ row }">
          <span v-if="row.kind !== 'board'" class="text-xs text-[var(--ef-text-muted)]">—</span>
          <div v-else class="flex flex-wrap items-center gap-1">
            <StatusBadge
              size="sm"
              :tone="row.board.status === 'ACTIVE' ? 'success' : 'neutral'"
              :label="t(`admin.forum.boards.status.${row.board.status}`)"
            />
            <StatusBadge
              v-if="row.board.viewAccess !== 'PUBLIC'"
              size="sm"
              tone="warning"
              :label="t(`admin.forum.boards.viewAccess.${row.board.viewAccess}`)"
            />
            <StatusBadge
              v-if="row.board.postAccess !== 'SIGNIN'"
              size="sm"
              tone="neutral"
              :label="t(`admin.forum.boards.postAccess.${row.board.postAccess}`)"
            />
          </div>
        </template>

        <template #cell-stats="{ row }">
          <span v-if="row.kind !== 'board'" class="text-xs text-[var(--ef-text-muted)]">—</span>
          <span v-else class="whitespace-nowrap text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('admin.forum.boards.statsCell', {
              topics: row.board.topicCount,
              replies: row.board.replyCount,
              follows: row.board.followCount
            }) }}
          </span>
        </template>

        <template #cell-actions="{ row }">
          <div v-if="row.kind === 'category'" class="board-row-actions">
            <md-filled-tonal-button
              type="button"
              class="board-compact-tonal"
              :data-testid="`admin-forum-add-under-category-${row.category.id}`"
              :disabled="saving || undefined"
              @click="openCreateBoard(row.category.id)"
            >
              <UIcon slot="icon" name="i-lucide-plus" class="size-3.5" />
              {{ t('admin.forum.boards.addBoard') }}
            </md-filled-tonal-button>
            <md-text-button type="button" data-testid="admin-forum-category-edit" @click="openEditCategory(row.category)">
              {{ t('admin.forum.categories.edit') }}
            </md-text-button>
            <md-text-button class="ui-danger-action-text" type="button" data-testid="admin-forum-category-delete" @click="removingCategory = row.category">
              {{ t('admin.forum.categories.delete') }}
            </md-text-button>
          </div>

          <div v-else-if="row.kind === 'uncategorized'" class="board-row-actions">
            <md-filled-tonal-button
              type="button"
              class="board-compact-tonal"
              data-testid="admin-forum-add-under-uncategorized"
              :disabled="saving || undefined"
              @click="openCreateBoard('')"
            >
              <UIcon slot="icon" name="i-lucide-plus" class="size-3.5" />
              {{ t('admin.forum.boards.addBoard') }}
            </md-filled-tonal-button>
          </div>

          <div v-else class="board-row-actions">
            <md-text-button type="button" data-testid="admin-forum-board-edit" @click="openEditBoard(row.board)">
              {{ t('admin.forum.boards.edit') }}
            </md-text-button>
            <md-text-button
              v-if="isAdministrator"
              type="button"
              data-testid="admin-forum-board-moderators"
              @click="managingModerators = row.board"
            >
              {{ t('admin.forum.moderators.action') }}
            </md-text-button>
          </div>
        </template>
      </DataTable>
    </div>

    <!-- 版块新建/编辑弹窗 -->
    <ModalDialog
      :open="editingBoard !== null"
      data-testid="admin-forum-board-dialog"
      icon="i-lucide-folder-tree"
      max-width="34rem"
      :title="editingBoard === 'create' ? t('admin.forum.boards.form.createTitle') : t('admin.forum.boards.form.editTitle')"
      @close="editingBoard = null"
    >
      <div class="ui-dialog-form">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('admin.forum.boards.form.slug') }}</span>
            <label class="ui-dialog-field">
              <input
                v-model.trim="boardForm.slug"
                type="text"
                data-testid="admin-forum-board-slug"
                :placeholder="t('admin.forum.boards.form.slugPlaceholder')"
                :disabled="editingBoard !== 'create'"
                maxlength="64"
                class="ui-dialog-field__input font-mono"
                :aria-label="t('admin.forum.boards.form.slug')"
              >
            </label>
          </div>
          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('admin.forum.boards.form.sort') }}</span>
            <label class="ui-dialog-field">
              <input
                v-model.number="boardForm.sort"
                type="number"
                :placeholder="t('admin.forum.boards.form.sort')"
                min="0"
                max="100000"
                class="ui-dialog-field__input"
                :aria-label="t('admin.forum.boards.form.sort')"
              >
            </label>
          </div>
        </div>

        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.forum.boards.form.name') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="boardForm.name"
              type="text"
              data-testid="admin-forum-board-name"
              :placeholder="t('admin.forum.boards.form.name')"
              required
              maxlength="64"
              class="ui-dialog-field__input"
              :aria-label="t('admin.forum.boards.form.name')"
            >
          </label>
        </div>

        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.forum.boards.form.description') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="boardForm.description"
              type="text"
              :placeholder="t('admin.forum.boards.form.description')"
              maxlength="255"
              class="ui-dialog-field__input"
              :aria-label="t('admin.forum.boards.form.description')"
            >
          </label>
        </div>

        <AdminIconPicker
          v-model="boardForm.icon"
          :label="t('admin.forum.boards.form.icon')"
          fallback-icon="i-lucide-message-square"
          :disabled="saving"
          test-id="admin-forum-board-icon"
        />

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
          <md-outlined-select
            class="w-full"
            menu-positioning="fixed"
            data-testid="admin-forum-board-category"
            :label="t('admin.forum.boards.form.category')"
            :value="boardForm.categoryId"
            :disabled="saving || undefined"
            @change="boardForm.categoryId = selectValue($event)"
          >
            <md-select-option value="">
              <div slot="headline">
                {{ t('admin.forum.boards.uncategorized') }}
              </div>
            </md-select-option>
            <md-select-option v-for="option in sortedCategories" :key="option.id" :value="option.id">
              <div slot="headline">
                {{ option.name }}
              </div>
            </md-select-option>
          </md-outlined-select>

          <md-outlined-select
            class="w-full"
            menu-positioning="fixed"
            data-testid="admin-forum-board-status"
            :label="t('admin.forum.boards.form.status')"
            :value="boardForm.status"
            :disabled="saving || undefined"
            @change="boardForm.status = selectValue($event) as 'ACTIVE' | 'HIDDEN'"
          >
            <md-select-option v-for="option in (['ACTIVE', 'HIDDEN'] as const)" :key="option" :value="option">
              <div slot="headline">
                {{ t(`admin.forum.boards.status.${option}`) }}
              </div>
            </md-select-option>
          </md-outlined-select>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <md-outlined-select
            class="w-full"
            menu-positioning="fixed"
            data-testid="admin-forum-board-view-access"
            :label="t('admin.forum.boards.form.viewAccess')"
            :value="boardForm.viewAccess"
            :disabled="saving || undefined"
            @change="boardForm.viewAccess = selectValue($event) as AdminForumViewAccess"
          >
            <md-select-option v-for="option in VIEW_ACCESS" :key="option" :value="option">
              <div slot="headline">
                {{ t(`admin.forum.boards.viewAccess.${option}`) }}
              </div>
            </md-select-option>
          </md-outlined-select>

          <md-outlined-select
            class="w-full"
            menu-positioning="fixed"
            data-testid="admin-forum-board-post-access"
            :label="t('admin.forum.boards.form.postAccess')"
            :value="boardForm.postAccess"
            :disabled="saving || undefined"
            @change="boardForm.postAccess = selectValue($event) as AdminForumPostAccess"
          >
            <md-select-option v-for="option in POST_ACCESS" :key="option" :value="option">
              <div slot="headline">
                {{ t(`admin.forum.boards.postAccess.${option}`) }}
              </div>
            </md-select-option>
          </md-outlined-select>
        </div>
      </div>

      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="editingBoard = null">
          {{ t('admin.forum.boards.form.cancel') }}
        </button>
        <button
          type="button"
          data-testid="admin-forum-board-save"
          :disabled="saving || !boardForm.name.trim()"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="saveBoard"
        >
          {{ t('admin.forum.boards.form.save') }}
        </button>
      </template>
    </ModalDialog>

    <!-- 版块分类新建/编辑弹窗 -->
    <ModalDialog
      :open="editingCategory !== null"
      data-testid="admin-forum-category-dialog"
      icon="i-lucide-folder-tree"
      :title="editingCategory === 'create' ? t('admin.forum.categories.form.createTitle') : t('admin.forum.categories.form.editTitle')"
      @close="editingCategory = null"
    >
      <div class="ui-dialog-form">
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.forum.categories.form.slug') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model.trim="categoryForm.slug"
              type="text"
              data-testid="admin-forum-category-slug"
              :placeholder="t('admin.forum.categories.form.slugPlaceholder')"
              :disabled="editingCategory !== 'create'"
              maxlength="64"
              class="ui-dialog-field__input font-mono"
              :aria-label="t('admin.forum.categories.form.slug')"
            >
          </label>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.forum.categories.form.name') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="categoryForm.name"
              type="text"
              data-testid="admin-forum-category-name"
              :placeholder="t('admin.forum.categories.form.name')"
              required
              maxlength="64"
              class="ui-dialog-field__input"
              :aria-label="t('admin.forum.categories.form.name')"
            >
          </label>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.forum.categories.form.sort') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model.number="categoryForm.sort"
              type="number"
              :placeholder="t('admin.forum.categories.form.sort')"
              min="0"
              max="100000"
              class="ui-dialog-field__input"
              :aria-label="t('admin.forum.categories.form.sort')"
            >
          </label>
        </div>
      </div>

      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="editingCategory = null">
          {{ t('admin.forum.boards.form.cancel') }}
        </button>
        <button
          type="button"
          data-testid="admin-forum-category-save"
          :disabled="saving || !categoryForm.name.trim()"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="saveCategory"
        >
          {{ t('admin.forum.boards.form.save') }}
        </button>
      </template>
    </ModalDialog>

    <!-- 版块分类删除确认弹窗 -->
    <ModalDialog
      :open="removingCategory !== null"
      data-testid="admin-forum-category-delete-dialog"
      icon="i-lucide-trash-2"
      :title="t('admin.forum.categories.deleteTitle')"
      @close="removingCategory = null"
    >
      <p class="ui-dialog-lead">
        {{ t('admin.forum.categories.deleteHint', {
          name: removingCategory?.name ?? '',
          count: removingCategory ? (boardsByCategory.grouped.get(removingCategory.id)?.length ?? removingCategory.boardCount) : 0
        }) }}
      </p>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="removingCategory = null">
          {{ t('admin.forum.boards.form.cancel') }}
        </button>
        <button
          type="button"
          data-testid="admin-forum-category-delete-confirm"
          :disabled="saving"
          class="ui-dialog-btn ui-dialog-btn--danger"
          @click="confirmRemoveCategory"
        >
          {{ t('admin.forum.categories.delete') }}
        </button>
      </template>
    </ModalDialog>

    <AdminForumModeratorsDialog
      v-if="isAdministrator && (moderatorsMounted || managingModerators !== null)"
      :board="managingModerators"
      @close="managingModerators = null"
    />
  </section>
</template>

<style scoped>
.board-row-actions {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  white-space: nowrap;
  --md-text-button-container-height: 32px;
  --md-text-button-leading-space: 10px;
  --md-text-button-trailing-space: 10px;
}

.board-compact-tonal {
  --md-filled-tonal-button-container-height: 30px;
  --md-filled-tonal-button-leading-space: 12px;
  --md-filled-tonal-button-trailing-space: 12px;
  --md-filled-tonal-button-with-leading-icon-leading-space: 10px;
  --md-filled-tonal-button-with-leading-icon-trailing-space: 12px;
}

.board-compact-btn {
  --md-text-button-container-height: 32px;
  --md-text-button-leading-space: 10px;
  --md-text-button-trailing-space: 10px;
}

.board-tree-toggle {
  min-width: 28px;
  min-height: 28px;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
}
</style>
