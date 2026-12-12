<script setup lang="ts">
/**
 * 论坛管理·版块：列表 + 新建/编辑表单（slug 创建后锁定；版块只停用不物理删）。
 * 分类与阅读/发帖门槛（老站 plate_cat / allow_view / add_limit）都在同一张表单里改。
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import AdminStatusBadge from '../AdminStatusBadge.vue'
import AdminForumModeratorsDialog from './AdminForumModeratorsDialog.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import {
  createAdminForumBoard,
  fetchAdminForumBoardCategories,
  fetchAdminForumBoards,
  updateAdminForumBoard,
  type AdminForumBoard,
  type AdminForumBoardCategory,
  type AdminForumPostAccess,
  type AdminForumViewAccess
} from '../../../features/forum/api/admin'

/** 与后端 V28 的 CHECK 约束一一对应 */
const VIEW_ACCESS: readonly AdminForumViewAccess[] = ['PUBLIC', 'SIGNIN', 'VIP']
const POST_ACCESS: readonly AdminForumPostAccess[] = ['ALL', 'SIGNIN', 'VIP', 'MODERATOR']

const { t } = useI18n()
const feedback = useFeedback()
const { isAdministrator, sessionKey } = useAuthSession()
const reads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)

const rows = ref<AdminForumBoard[]>([])
const categories = ref<AdminForumBoardCategory[]>([])
const pending = ref(false)
const saving = ref(false)
/** 表单态：null 关闭；'create' 新建；否则为编辑目标 */
const editing = ref<'create' | AdminForumBoard | null>(null)
/** 版主名单弹层的目标版块；null 关闭 */
const managingModerators = ref<AdminForumBoard | null>(null)

const form = reactive({
  slug: '',
  name: '',
  description: '',
  icon: '',
  sort: 0,
  status: 'ACTIVE' as 'ACTIVE' | 'HIDDEN',
  /** 空串表示未分类；提交时转成 null */
  categoryId: '',
  viewAccess: 'PUBLIC' as AdminForumViewAccess,
  postAccess: 'SIGNIN' as AdminForumPostAccess
})
watch(sessionKey, () => {
  rows.value = []; categories.value = []; pending.value = false; saving.value = false
  editing.value = null; managingModerators.value = null
  Object.assign(form, { slug: '', name: '', description: '', icon: '', sort: 0, status: 'ACTIVE',
    categoryId: '', viewAccess: 'PUBLIC', postAccess: 'SIGNIN' })
}, { flush: 'sync' })

/** 提交前把表单里的空串分类映射成后端的 null。 */
function toPayload() {
  return {
    name: form.name,
    description: form.description,
    icon: form.icon,
    sort: form.sort,
    status: form.status,
    categoryId: form.categoryId || null,
    viewAccess: form.viewAccess,
    postAccess: form.postAccess
  }
}

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'id', label: t('admin.forum.boards.columns.id'), width: '4rem' },
  { key: 'board', label: t('admin.forum.boards.columns.board') },
  { key: 'slug', label: t('admin.forum.boards.columns.slug'), width: '9rem' },
  { key: 'category', label: t('admin.forum.boards.columns.category'), width: '8rem' },
  { key: 'access', label: t('admin.forum.boards.columns.access'), width: '9rem' },
  { key: 'sort', label: t('admin.forum.boards.columns.sort'), width: '5rem' },
  { key: 'status', label: t('admin.forum.boards.columns.status'), width: '6rem' },
  { key: 'stats', label: t('admin.forum.boards.columns.stats'), width: '15rem' },
  { key: 'actions', label: t('admin.forum.boards.columns.actions'), align: 'right', width: '11rem' }
])

async function load() {
  const request = reads.begin(true)
  pending.value = true
  try {
    // 分类是版块表单的下拉数据源，两者一起取，避免打开弹层时才发第二个请求
    const [boards, cats] = await Promise.all([
      fetchAdminForumBoards({ signal: request.signal }), fetchAdminForumBoardCategories({ signal: request.signal })
    ])
    if (!request.current()) return
    rows.value = boards
    categories.value = cats
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

function openCreate() {
  editing.value = 'create'
  Object.assign(form, {
    slug: '', name: '', description: '', icon: '', sort: (rows.value.length + 1) * 10, status: 'ACTIVE',
    categoryId: '', viewAccess: 'PUBLIC', postAccess: 'SIGNIN'
  })
}

function openEdit(board: AdminForumBoard) {
  editing.value = board
  Object.assign(form, {
    slug: board.slug,
    name: board.name,
    description: board.description,
    icon: board.icon,
    sort: board.sort,
    status: board.status,
    categoryId: board.categoryId ?? '',
    viewAccess: board.viewAccess,
    postAccess: board.postAccess
  })
}

async function save() {
  if (saving.value || !editing.value) return
  const request = writes.begin()
  const target = editing.value
  saving.value = true
  try {
    if (target === 'create') {
      await createAdminForumBoard({ ...toPayload(), slug: form.slug }, { signal: request.signal })
      if (!request.current()) return
      feedback.success(t('admin.forum.boards.createSuccess'))
    } else {
      await updateAdminForumBoard(target.id, toPayload(), { signal: request.signal })
      if (!request.current()) return
      feedback.success(t('admin.forum.boards.updateSuccess'))
    }
    if (editing.value === target) editing.value = null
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

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div class="space-y-3">
    <div class="flex justify-end">
      <md-filled-button type="button" data-testid="admin-forum-board-create" @click="openCreate">
        <UIcon slot="icon" name="i-lucide-plus" />
        {{ t('admin.forum.boards.create') }}
      </md-filled-button>
    </div>

    <DataTable
      :columns="columns"
      :rows="rows"
      :loading="pending"
      :empty-text="t('admin.forum.boards.empty')"
      data-testid="admin-forum-boards-table"
    >
      <template #cell-board="{ row }">
        <div class="flex min-w-0 items-center gap-2">
          <UIcon :name="(row as AdminForumBoard).icon || 'i-lucide-message-square'" class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
          <div class="min-w-0">
            <p class="truncate font-semibold">{{ (row as AdminForumBoard).name }}</p>
            <p class="truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ (row as AdminForumBoard).description }}</p>
          </div>
        </div>
      </template>
      <template #cell-slug="{ row }">
        <code class="text-xs">{{ (row as AdminForumBoard).slug }}</code>
      </template>
      <template #cell-category="{ row }">
        <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ (row as AdminForumBoard).categoryName || t('admin.forum.boards.uncategorized') }}
        </span>
      </template>
      <!-- 只显示非默认门槛：全是默认值时列里留空比铺满"公开/登录"更好读 -->
      <template #cell-access="{ row }">
        <div class="flex flex-wrap gap-1">
          <AdminStatusBadge
            v-if="(row as AdminForumBoard).viewAccess !== 'PUBLIC'"
            size="sm"
            tone="warning"
            :label="t(`admin.forum.boards.viewAccess.${(row as AdminForumBoard).viewAccess}`)"
          />
          <AdminStatusBadge
            v-if="(row as AdminForumBoard).postAccess !== 'SIGNIN'"
            size="sm"
            tone="neutral"
            :label="t(`admin.forum.boards.postAccess.${(row as AdminForumBoard).postAccess}`)"
          />
        </div>
      </template>
      <template #cell-status="{ row }">
        <AdminStatusBadge
          :tone="(row as AdminForumBoard).status === 'ACTIVE' ? 'success' : 'neutral'"
          :label="t(`admin.forum.boards.status.${(row as AdminForumBoard).status}`)"
        />
      </template>
      <template #cell-stats="{ row }">
        <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('admin.forum.boards.statsCell', {
            topics: (row as AdminForumBoard).topicCount,
            replies: (row as AdminForumBoard).replyCount,
            follows: (row as AdminForumBoard).followCount
          }) }}
        </span>
      </template>
      <template #cell-actions="{ row }">
        <md-text-button type="button" data-testid="admin-forum-board-edit" @click="openEdit(row as AdminForumBoard)">
          {{ t('admin.forum.boards.edit') }}
        </md-text-button>
        <md-text-button
          v-if="isAdministrator"
          type="button"
          data-testid="admin-forum-board-moderators"
          @click="managingModerators = row as AdminForumBoard"
        >
          {{ t('admin.forum.moderators.action') }}
        </md-text-button>
      </template>
    </DataTable>

    <!-- 新建/编辑表单弹层 -->
    <ModalDialog
      :open="editing !== null"
      data-testid="admin-forum-board-dialog"
      icon="i-lucide-layout-list"
      :title="editing === 'create' ? t('admin.forum.boards.form.createTitle') : t('admin.forum.boards.form.editTitle')"
      @close="editing = null"
    >
      <div class="ui-dialog-form">
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.forum.boards.form.slug') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model.trim="form.slug"
              type="text"
              data-testid="admin-forum-board-slug"
              :placeholder="t('admin.forum.boards.form.slugPlaceholder')"
              :disabled="editing !== 'create'"
              maxlength="64"
              class="ui-dialog-field__input"
            >
          </label>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.forum.boards.form.name') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="form.name"
              type="text"
              data-testid="admin-forum-board-name"
              :placeholder="t('admin.forum.boards.form.name')"
              required
              maxlength="64"
              class="ui-dialog-field__input"
            >
          </label>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.forum.boards.form.description') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="form.description"
              type="text"
              :placeholder="t('admin.forum.boards.form.description')"
              maxlength="255"
              class="ui-dialog-field__input"
            >
          </label>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('admin.forum.boards.form.icon') }}</span>
            <label class="ui-dialog-field">
              <input
                v-model.trim="form.icon"
                type="text"
                maxlength="128"
                placeholder="i-lucide-coffee"
                class="ui-dialog-field__input"
              >
            </label>
          </div>
          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('admin.forum.boards.form.sort') }}</span>
            <label class="ui-dialog-field">
              <input
                v-model.number="form.sort"
                type="number"
                :placeholder="t('admin.forum.boards.form.sort')"
                min="0"
                max="100000"
                class="ui-dialog-field__input"
              >
            </label>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('admin.forum.boards.form.category') }}</span>
            <label class="ui-dialog-field ui-dialog-field--select">
              <select
                v-model="form.categoryId"
                data-testid="admin-forum-board-category"
                :aria-label="t('admin.forum.boards.form.category')"
                class="ui-dialog-field__input"
              >
                <option value="">{{ t('admin.forum.boards.uncategorized') }}</option>
                <option v-for="option in categories" :key="option.id" :value="option.id">{{ option.name }}</option>
              </select>
            </label>
          </div>
          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('admin.forum.boards.form.status') }}</span>
            <label class="ui-dialog-field ui-dialog-field--select">
              <select
                v-model="form.status"
                :aria-label="t('admin.forum.boards.form.status')"
                class="ui-dialog-field__input"
              >
                <option v-for="option in (['ACTIVE', 'HIDDEN'] as const)" :key="option" :value="option">
                  {{ t(`admin.forum.boards.status.${option}`) }}
                </option>
              </select>
            </label>
          </div>
        </div>
        <!-- 阅读门槛不达标的人连帖子都不列出来；发帖门槛只挡发帖 -->
        <div class="grid grid-cols-2 gap-3">
          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('admin.forum.boards.form.viewAccess') }}</span>
            <label class="ui-dialog-field ui-dialog-field--select">
              <select
                v-model="form.viewAccess"
                data-testid="admin-forum-board-view-access"
                :aria-label="t('admin.forum.boards.form.viewAccess')"
                class="ui-dialog-field__input"
              >
                <option v-for="option in VIEW_ACCESS" :key="option" :value="option">
                  {{ t(`admin.forum.boards.viewAccess.${option}`) }}
                </option>
              </select>
            </label>
          </div>
          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('admin.forum.boards.form.postAccess') }}</span>
            <label class="ui-dialog-field ui-dialog-field--select">
              <select
                v-model="form.postAccess"
                data-testid="admin-forum-board-post-access"
                :aria-label="t('admin.forum.boards.form.postAccess')"
                class="ui-dialog-field__input"
              >
                <option v-for="option in POST_ACCESS" :key="option" :value="option">
                  {{ t(`admin.forum.boards.postAccess.${option}`) }}
                </option>
              </select>
            </label>
          </div>
        </div>
      </div>

      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="editing = null">
          {{ t('admin.forum.boards.form.cancel') }}
        </button>
        <button
          type="button"
          data-testid="admin-forum-board-save"
          :disabled="saving || !form.name.trim()"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="save"
        >
          {{ t('admin.forum.boards.form.save') }}
        </button>
      </template>
    </ModalDialog>

    <AdminForumModeratorsDialog v-if="isAdministrator" :board="managingModerators" @close="managingModerators = null" />
  </div>
</template>
