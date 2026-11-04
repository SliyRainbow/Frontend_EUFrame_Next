<script setup lang="ts">
/**
 * 论坛管理·版主名单：查看/任命/移除某版块的版主。
 *
 * 任免只有管理员能做（后端把这组端点放在 /api/admin/** 下），版主自己不能发展下线。
 * 选人复用站内用户搜索（与 @ 提及同一个接口），避免让管理员手填用户 id。
 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import { ApiError } from '../../../services/http'
import { fetchSearchResult, type SearchUser } from '../../../services/search/search'
import {
  fetchAdminForumModerators,
  grantAdminForumModerator,
  revokeAdminForumModerator,
  type AdminForumBoard,
  type AdminForumModerator
} from '../../../services/admin/forum'

const props = defineProps<{ board: AdminForumBoard | null }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

const moderators = ref<AdminForumModerator[]>([])
const loading = ref(false)
const saving = ref(false)

const keyword = ref('')
const candidates = ref<SearchUser[]>([])
const searching = ref(false)

const SEARCH_DEBOUNCE_MS = 250
let timer: ReturnType<typeof setTimeout> | null = null
/** 只认最后一次请求的结果，避免慢响应覆盖快响应 */
let sequence = 0

function clearTimer() {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
}

onBeforeUnmount(clearTimer)

watch(() => props.board, (board) => {
  clearTimer()
  keyword.value = ''
  candidates.value = []
  moderators.value = []
  if (board) void load(board.id)
}, { immediate: true })

async function load(boardId: string) {
  loading.value = true
  try {
    moderators.value = await fetchAdminForumModerators(boardId, { apiBase })
  } catch (error) {
    report(error)
  } finally {
    loading.value = false
  }
}

watch(keyword, (value) => {
  clearTimer()
  const term = value.trim()
  if (term.length < 1) {
    candidates.value = []
    return
  }
  timer = setTimeout(() => void search(term), SEARCH_DEBOUNCE_MS)
})

async function search(term: string) {
  const ticket = ++sequence
  searching.value = true
  try {
    const page = await fetchSearchResult<SearchUser>({ keyword: term, type: 'USER', page: 1, size: 6 }, { apiBase })
    if (ticket === sequence) candidates.value = page.content
  } catch {
    if (ticket === sequence) candidates.value = []
  } finally {
    if (ticket === sequence) searching.value = false
  }
}

async function grant(user: SearchUser) {
  const board = props.board
  if (!board || saving.value) return
  saving.value = true
  try {
    feedback.success(await grantAdminForumModerator(board.id, user.id, { apiBase }))
    keyword.value = ''
    candidates.value = []
    await load(board.id)
  } catch (error) {
    report(error)
  } finally {
    saving.value = false
  }
}

async function revoke(person: AdminForumModerator) {
  const board = props.board
  if (!board || saving.value) return
  saving.value = true
  try {
    feedback.success(await revokeAdminForumModerator(board.id, person.userId, { apiBase }))
    await load(board.id)
  } catch (error) {
    report(error)
  } finally {
    saving.value = false
  }
}

function report(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <ModalDialog
    :open="board !== null"
    data-testid="admin-forum-moderators-dialog"
    icon="i-lucide-shield-check"
    :title="t('admin.forum.moderators.title', { board: board?.name ?? '' })"
    @close="emit('close')"
  >
    <div class="grid gap-4">
      <!-- 现任版主 -->
      <div>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.forum.moderators.current') }}</p>
        <p v-if="loading" class="mt-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('admin.common.loading') }}
        </p>
        <p v-else-if="!moderators.length" class="mt-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('admin.forum.moderators.empty') }}
        </p>
        <ul v-else class="mt-2 grid gap-1.5" data-testid="admin-forum-moderator-list">
          <li
            v-for="person in moderators"
            :key="person.userId"
            class="flex items-center gap-2 rounded-xl bg-[var(--md-sys-color-surface-container-low)] px-3 py-2"
          >
            <img :src="person.avatarUrl" :alt="person.displayName" class="size-7 rounded-full object-cover">
            <span class="min-w-0 flex-1 truncate text-sm">{{ person.displayName }}</span>
            <md-text-button type="button" :disabled="saving" @click="revoke(person)">
              {{ t('admin.forum.moderators.revoke') }}
            </md-text-button>
          </li>
        </ul>
      </div>

      <!-- 任命：搜用户 -->
      <div>
        <md-outlined-text-field
          class="w-full"
          data-testid="admin-forum-moderator-search"
          :label="t('admin.forum.moderators.searchLabel')"
          :value="keyword"
          maxlength="40"
          :supporting-text="t('admin.forum.moderators.searchHint')"
          @input="keyword = valueFromEvent($event)"
        />
        <p v-if="searching" class="mt-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('admin.common.loading') }}
        </p>
        <ul v-else-if="candidates.length" class="mt-2 grid gap-1.5" data-testid="admin-forum-moderator-candidates">
          <li
            v-for="user in candidates"
            :key="user.id"
            class="flex items-center gap-2 rounded-xl bg-[var(--md-sys-color-surface-container-low)] px-3 py-2"
          >
            <img :src="safeImageUrl(user.avatar)" :alt="user.nickname ?? ''" class="size-7 rounded-full object-cover">
            <span class="min-w-0 flex-1 truncate text-sm">{{ user.nickname || user.username }}</span>
            <md-text-button type="button" :disabled="saving" @click="grant(user)">
              {{ t('admin.forum.moderators.grant') }}
            </md-text-button>
          </li>
        </ul>
      </div>
    </div>

    <template #actions>
      <md-text-button type="button" @click="emit('close')">
        {{ t('admin.forum.boards.form.cancel') }}
      </md-text-button>
    </template>
  </ModalDialog>
</template>
