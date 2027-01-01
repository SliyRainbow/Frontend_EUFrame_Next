<script setup lang="ts">
/**
 * 论坛管理·版主名单：查看/任命/移除某版块的版主。
 *
 * 任免只有管理员能做（后端把这组端点放在 /api/v1/admin/** 下），版主自己不能发展下线。
 * 选人复用站内用户搜索（与 @ 提及同一个接口），避免让管理员手填用户 id。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import ConfirmDialog from '../../ui/ConfirmDialog.vue'
import { useDebouncedTimer } from '../../../composables/ui/useDebouncedTimer'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { safeImageUrl } from '../../../utils/safeUrl'
import { ApiError } from '../../../services/http'
import { fetchSearchResult, type SearchUser } from '../../../features/discovery/api/search'
import {
  fetchAdminForumModerators,
  grantAdminForumModerator,
  revokeAdminForumModerator,
  type AdminForumBoard,
  type AdminForumModerator
} from '../../../features/forum/api/admin'

const props = defineProps<{ board: AdminForumBoard | null }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const { sessionKey, isAuthenticated } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, props.board?.id]))
const reads = useRequestScope(identity)
const searches = useRequestScope(identity)
const writes = useRequestScope(identity)

const moderators = ref<AdminForumModerator[]>([])
const loading = ref(false)
const saving = ref(false)
const pendingRevoke = ref<AdminForumModerator | null>(null)

const keyword = ref('')
const candidates = ref<SearchUser[]>([])
const searching = ref(false)

const SEARCH_DEBOUNCE_MS = 250
const { schedule: scheduleSearch, cancel: cancelScheduledSearch } = useDebouncedTimer(SEARCH_DEBOUNCE_MS)

watch(identity, () => {
  cancelScheduledSearch()
  keyword.value = ''
  candidates.value = []
  moderators.value = []
  loading.value = false
  searching.value = false
  saving.value = false
  pendingRevoke.value = null
  if (props.board && isAuthenticated.value) void load(props.board.id)
}, { immediate: true, flush: 'sync' })

async function load(boardId: string) {
  const request = reads.begin(true)
  loading.value = true
  try {
    const result = await fetchAdminForumModerators(boardId, { apiBase, signal: request.signal })
    if (request.current()) moderators.value = result
  } catch (error) {
    if (request.current()) report(error)
  } finally {
    if (request.current()) loading.value = false
    request.finish()
  }
}

watch(keyword, (value) => {
  cancelScheduledSearch()
  searches.invalidate()
  candidates.value = []
  searching.value = false
  const term = value.trim()
  if (!term || !props.board || !isAuthenticated.value) return
  scheduleSearch(() => void search(term))
}, { flush: 'sync' })

async function search(term: string) {
  const request = searches.begin(true)
  searching.value = true
  try {
    const page = await fetchSearchResult<SearchUser>({ keyword: term, type: 'USER', page: 1, size: 6 }, { apiBase, signal: request.signal })
    if (request.current()) candidates.value = page.content
  } catch {
    if (request.current()) candidates.value = []
  } finally {
    if (request.current()) searching.value = false
    request.finish()
  }
}

async function grant(user: SearchUser) {
  const board = props.board
  if (!board || !isAuthenticated.value || saving.value) return
  const request = writes.begin()
  saving.value = true
  try {
    const message = await grantAdminForumModerator(board.id, user.id, { apiBase, signal: request.signal })
    if (!request.current()) return
    feedback.success(message)
    keyword.value = ''
    candidates.value = []
    await load(board.id)
  } catch (error) {
    if (request.current()) report(error)
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

async function revoke(person: AdminForumModerator) {
  const board = props.board
  if (!board || !isAuthenticated.value || saving.value) return
  const request = writes.begin()
  saving.value = true
  try {
    const message = await revokeAdminForumModerator(board.id, person.userId, { apiBase, signal: request.signal })
    if (!request.current()) return
    feedback.success(message)
    await load(board.id)
  } catch (error) {
    if (request.current()) report(error)
  } finally {
    if (request.current()) {
      saving.value = false
      pendingRevoke.value = null
    }
    request.finish()
  }
}

function confirmRevoke() {
  if (pendingRevoke.value) void revoke(pendingRevoke.value)
}

function close() {
  cancelScheduledSearch()
  pendingRevoke.value = null
  reads.invalidate()
  searches.invalidate()
  writes.invalidate()
  emit('close')
}

function report(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}
</script>

<template>
  <ModalDialog
    :open="board !== null"
    data-testid="admin-forum-moderators-dialog"
    icon="i-lucide-shield-check"
    :title="t('admin.forum.moderators.title', { board: board?.name ?? '' })"
    @close="close"
  >
    <div class="ui-dialog-form">
      <!-- 现任版主 -->
      <div>
        <p class="ui-dialog-field-label m-0">
          {{ t('admin.forum.moderators.current') }}
        </p>
        <p v-if="loading" class="mt-2 px-0.5 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('admin.common.loading') }}
        </p>
        <p v-else-if="!moderators.length" class="mt-2 px-0.5 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('admin.forum.moderators.empty') }}
        </p>
        <ul v-else class="mt-2 grid gap-1.5" data-testid="admin-forum-moderator-list">
          <li
            v-for="person in moderators"
            :key="person.userId"
            class="flex items-center gap-2 rounded-xl bg-[var(--md-sys-color-surface-container-low)] px-3 py-2"
          >
            <img loading="lazy" decoding="async" :src="person.avatarUrl" :alt="person.displayName" class="size-7 rounded-full object-cover">
            <span class="min-w-0 flex-1 truncate text-sm">{{ person.displayName }}</span>
            <button type="button" :disabled="saving" class="ui-dialog-btn ui-dialog-btn--text !h-8 !px-3 !text-xs" @click="pendingRevoke = person">
              {{ t('admin.forum.moderators.revoke') }}
            </button>
          </li>
        </ul>
      </div>

      <!-- 任命：搜用户 -->
      <div class="ui-dialog-field-group">
        <span class="ui-dialog-field-label">{{ t('admin.forum.moderators.searchLabel') }}</span>
        <label class="ui-dialog-field ui-dialog-field--with-icon">
          <span class="ui-dialog-field__icon"><UIcon name="i-lucide-search" class="size-4" /></span>
          <input
            v-model="keyword"
            type="text"
            data-testid="admin-forum-moderator-search"
            :placeholder="t('admin.forum.moderators.searchLabel')"
            maxlength="40"
            class="ui-dialog-field__input"
            :aria-label="t('admin.forum.moderators.searchLabel')"
          >
        </label>
        <p class="ui-dialog-field__hint m-0">
          {{ t('admin.forum.moderators.searchHint') }}
        </p>
        <p v-if="searching" class="mt-1 px-0.5 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('admin.common.loading') }}
        </p>
        <ul v-else-if="candidates.length" class="mt-1 grid gap-1.5" data-testid="admin-forum-moderator-candidates">
          <li
            v-for="user in candidates"
            :key="user.id"
            class="flex items-center gap-2 rounded-xl bg-[var(--md-sys-color-surface-container-low)] px-3 py-2"
          >
            <img loading="lazy" decoding="async" :src="safeImageUrl(user.avatar)" :alt="user.nickname ?? ''" class="size-7 rounded-full object-cover">
            <span class="min-w-0 flex-1 truncate text-sm">{{ user.nickname || user.username }}</span>
            <button type="button" :disabled="saving" class="ui-dialog-btn ui-dialog-btn--tonal !h-8 !px-3 !text-xs" @click="grant(user)">
              {{ t('admin.forum.moderators.grant') }}
            </button>
          </li>
        </ul>
      </div>
    </div>

    <template #actions>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="close">
        {{ t('admin.forum.boards.form.cancel') }}
      </button>
    </template>
  </ModalDialog>

  <ConfirmDialog
    :open="pendingRevoke !== null"
    test-id="admin-forum-moderator-revoke-dialog"
    confirm-test-id="admin-forum-moderator-revoke-confirm"
    tone="danger"
    :title="t('admin.forum.moderators.revokeConfirmTitle')"
    :message="pendingRevoke ? t('admin.forum.moderators.revokeConfirmMessage', { user: pendingRevoke.displayName, board: board?.name ?? '' }) : ''"
    :confirm-label="t('admin.forum.moderators.revoke')"
    :submitting="saving"
    @close="!saving && (pendingRevoke = null)"
    @confirm="confirmRevoke"
  />
</template>
