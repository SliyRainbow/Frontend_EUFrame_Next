<script setup lang="ts">
/**
 * 版块版主名单（公开信息）+ 申请当版主的入口。
 * useAsyncData 按 slug 作 key：同版块内切帖子不会重复请求，SSR 首屏直出。
 *
 * 申请入口对任意登录用户开放（后端幂等去重待处理申请），且不因"这个版块暂无版主"而隐藏——
 * 恰恰是没人管的版块最需要有人来申请。
 */
import { computed, ref, toRef } from 'vue'
import { useAsyncData, useI18n, useRuntimeConfig } from '#imports'
import ConfirmDialog from '../ui/ConfirmDialog.vue'
import { fetchBoardModerators, type ForumBoardModerator } from '../../features/forum/api/moderation'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useForumModeration } from '../../composables/forum/useForumModeration'
import { useFeedback } from '../../composables/ui/useFeedback'
import { safeImageUrl } from '../../utils/safeUrl'

const props = defineProps<{ boardSlug: string }>()

const { t } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const slug = toRef(props, 'boardSlug')
const feedback = useFeedback()
const { isAuthenticated } = useAuthSession()
const { canModerate, submitting, applyForModerator } = useForumModeration()

const { data } = useAsyncData<ForumBoardModerator[]>(
  computed(() => `board-moderators:${slug.value}`),
  async () => (slug.value ? await fetchBoardModerators(slug.value, { apiBase }) : []),
  { watch: [slug], default: () => [] }
)

const moderators = computed(() => data.value ?? [])
/** 已经能管这个版块的人不用再申请 */
const canApply = computed(() => isAuthenticated.value && !canModerate(slug.value))

const applyOpen = ref(false)
const reason = ref('')

async function submitApplication() {
  const detail = reason.value.trim() || undefined
  applyOpen.value = false
  reason.value = ''
  try {
    const message = await applyForModerator(slug.value, detail)
    if (message !== null) feedback.success({ title: message })
  } catch {
    // ApiError 已由全局 http-errors 插件 toast
  }
}
</script>

<template>
  <div
    v-if="moderators.length || canApply"
    data-testid="board-moderators"
    class="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800"
  >
    <span v-if="moderators.length" class="shrink-0 text-xs text-slate-400">{{ t('forum.moderation.moderators') }}</span>
    <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <NuxtLink
        v-for="person in moderators"
        :key="person.userId"
        :to="`/user/${person.userId}`"
        class="inline-flex max-w-full items-center gap-1 text-xs text-slate-500 transition-colors hover:text-blue-600 dark:text-slate-400"
      >
        <img
          decoding="async"
          :src="safeImageUrl(person.avatarUrl)"
          :alt="person.displayName"
          class="size-4 rounded-full object-cover"
          loading="lazy"
        >
        <span class="truncate">{{ person.displayName }}</span>
      </NuxtLink>
    </div>
    <md-text-button
      v-if="canApply"
      type="button"
      data-testid="board-moderator-apply"
      class="moderator-apply ml-auto shrink-0"
      @click="applyOpen = true"
    >
      {{ t('forum.moderation.apply') }}
    </md-text-button>

    <ConfirmDialog
      :open="applyOpen"
      :message="t('forum.moderation.applyTitle')"
      :submitting="submitting"
      tone="primary"
      test-id="board-moderator-apply-dialog"
      confirm-test-id="forum-confirm-submit"
      @confirm="submitApplication"
      @close="applyOpen = false"
    >
      <textarea
        v-model="reason"
        data-testid="board-moderator-apply-reason"
        rows="3"
        maxlength="500"
        :aria-label="t('forum.moderation.applyPlaceholder')"
        :placeholder="t('forum.moderation.applyPlaceholder')"
        class="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
      />
    </ConfirmDialog>
  </div>
</template>

<style scoped>
/* 版主申请是行内次要动作：文字按钮，高度压到 28px 与头像行对齐 */
.moderator-apply {
  --md-text-button-container-height: 1.75rem;
  --md-text-button-label-text-size: 0.75rem;
}
</style>
