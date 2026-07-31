<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { ArticleCommentView } from '../../../features/content/api/article-detail'

const props = defineProps<{
  comment: ArticleCommentView
  prefix: string
  targetCommentId: string
  creationAllowed: boolean
  likingIds: string[]
  replyingToId: string | null
  replyDraft: string
}>()

const emit = defineEmits<{
  (event: 'view-user', userId: string): void
  (event: 'like', comment: ArticleCommentView): void
  (event: 'reply-toggle', rootCommentId: string): void
  (event: 'reply-submit', rootCommentId: string, replyToUserId: string): void
  (event: 'update:replyDraft', value: string): void
}>()

const { t } = useI18n()
const likingSet = computed(() => new Set(props.likingIds))
const replyDraftModel = computed({
  get: () => props.replyDraft,
  set: value => emit('update:replyDraft', value)
})

function avatarUrl(raw: string | null | undefined): string {
  return safeImageUrl(raw)
}
</script>

<template>
  <article
    :id="`comment-${comment.id}`"
    class="flex gap-3 rounded-lg pb-4"
    :class="{ 'comment-target-highlight': targetCommentId === comment.id }"
    data-testid="comment-item"
    :data-comment-id="comment.id"
  >
    <button
      type="button"
      class="size-11 shrink-0 rounded-full transition hover:ring-2 hover:ring-blue-200 dark:hover:ring-blue-900"
      :aria-label="comment.author"
      @click="comment.userId && emit('view-user', comment.userId)"
    >
      <img v-if="avatarUrl(comment.avatarUrl)" data-testid="comment-avatar-image" class="size-11 rounded-full object-cover" :src="avatarUrl(comment.avatarUrl)" :alt="comment.author">
      <div v-else data-testid="comment-avatar-fallback" class="grid size-11 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
        <UIcon name="i-lucide-user" class="size-5" />
      </div>
    </button>
    <div class="min-w-0 flex-1">
      <div class="flex items-center gap-2 text-xs">
        <button type="button" class="font-bold text-slate-800 transition hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-300" @click="comment.userId && emit('view-user', comment.userId)">
          {{ comment.author }}
        </button>
        <span class="rounded bg-slate-100 px-1 text-[0.625rem] text-slate-400 dark:bg-slate-800">{{ t(`${prefix}.commentItem.levelBadge`) }}</span>
      </div>
      <p class="mt-1 text-sm text-slate-700 dark:text-slate-200">{{ comment.content }}</p>
      <div class="mt-2 flex items-center gap-4 text-xs">
        <span class="text-slate-400">{{ comment.postedAt }}</span>
        <button
          type="button"
          data-testid="comment-like-button"
          :disabled="likingSet.has(comment.id)"
          :class="['inline-flex items-center gap-1 transition disabled:opacity-60', comment.isLiked ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 hover:text-blue-600 dark:hover:text-blue-400']"
          @click="emit('like', comment)"
        >
          <UIcon name="i-lucide-thumbs-up" class="size-3.5" />
          <span>{{ comment.likes || t(`${prefix}.comments.like`) }}</span>
        </button>
        <button
          v-if="creationAllowed"
          type="button"
          data-testid="comment-reply-button"
          class="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
          @click="emit('reply-toggle', comment.id)"
        >
          {{ replyingToId === comment.id ? t(`${prefix}.comments.cancelReply`) : t(`${prefix}.comments.reply`) }}
        </button>
      </div>

      <div v-if="replyingToId === comment.id" class="mt-2 flex gap-2">
        <input
          v-model="replyDraftModel"
          data-testid="comment-reply-input"
          type="text"
          :placeholder="t(`${prefix}.comments.replyPlaceholder`, { user: comment.author })"
          class="min-w-0 flex-1 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-700 outline-none ring-1 ring-transparent focus:ring-blue-200 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-blue-800"
          @keyup.enter="comment.userId && emit('reply-submit', comment.id, comment.userId)"
        >
        <button
          type="button"
          data-testid="comment-reply-submit"
          :disabled="!replyDraft.trim()"
          class="rounded-md bg-blue-600 px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800"
          @click="comment.userId && emit('reply-submit', comment.id, comment.userId)"
        >
          {{ t(`${prefix}.comments.submit`) }}
        </button>
      </div>

      <div v-if="comment.children?.length" class="mt-3 space-y-3 border-l-2 border-slate-100 pl-3 dark:border-slate-800">
        <article
          v-for="child in comment.children"
          :id="`comment-${child.id}`"
          :key="child.id"
          class="flex gap-2 rounded-lg"
          :class="{ 'comment-target-highlight': targetCommentId === child.id }"
          data-testid="comment-reply-item"
          :data-comment-id="child.id"
        >
          <button type="button" class="size-8 shrink-0 rounded-full transition hover:ring-2 hover:ring-blue-200 dark:hover:ring-blue-900" :aria-label="child.author" @click="child.userId && emit('view-user', child.userId)">
            <img v-if="avatarUrl(child.avatarUrl)" class="size-8 rounded-full object-cover" :src="avatarUrl(child.avatarUrl)" :alt="child.author">
            <div v-else class="grid size-8 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"><UIcon name="i-lucide-user" class="size-4" /></div>
          </button>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5 text-xs">
              <button type="button" class="font-semibold text-slate-700 hover:text-blue-600 dark:text-slate-200 dark:hover:text-blue-300" @click="child.userId && emit('view-user', child.userId)">{{ child.author }}</button>
              <template v-if="child.replyToUser">
                <span class="text-slate-400">{{ t(`${prefix}.comments.replyingTo`) }}</span>
                <button type="button" class="font-semibold text-slate-700 hover:text-blue-600 dark:text-slate-200 dark:hover:text-blue-300" @click="child.replyToUserId && emit('view-user', child.replyToUserId)">{{ child.replyToUser }}</button>
              </template>
            </div>
            <p class="mt-0.5 text-sm text-slate-700 dark:text-slate-200">{{ child.content }}</p>
            <div class="mt-1 flex items-center gap-3 text-xs">
              <span class="text-slate-400">{{ child.postedAt }}</span>
              <button type="button" :disabled="likingSet.has(child.id)" :class="['inline-flex items-center gap-1 transition disabled:opacity-60', child.isLiked ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 hover:text-blue-600 dark:hover:text-blue-400']" @click="emit('like', child)">
                <UIcon name="i-lucide-thumbs-up" class="size-3" />
                <span>{{ child.likes || t(`${prefix}.comments.like`) }}</span>
              </button>
            </div>
          </div>
        </article>
      </div>
    </div>
  </article>
</template>

<style scoped>
.comment-target-highlight {
  animation: comment-target-flash 1.8s ease-out 2;
}

@keyframes comment-target-flash {
  0%, 100% { background-color: transparent; box-shadow: 0 0 0 0 transparent; }
  35% { background-color: rgb(219 234 254 / 0.9); box-shadow: 0 0 0 4px rgb(59 130 246 / 0.22); }
}

:global(.dark) .comment-target-highlight {
  animation-name: comment-target-flash-dark;
}

@keyframes comment-target-flash-dark {
  0%, 100% { background-color: transparent; box-shadow: 0 0 0 0 transparent; }
  35% { background-color: rgb(30 58 138 / 0.42); box-shadow: 0 0 0 4px rgb(96 165 250 / 0.28); }
}

@media (prefers-reduced-motion: reduce) {
  .comment-target-highlight {
    animation-duration: 0.01ms;
    background-color: rgb(219 234 254 / 0.9);
    box-shadow: 0 0 0 3px rgb(59 130 246 / 0.28);
  }

  :global(.dark) .comment-target-highlight {
    background-color: rgb(30 58 138 / 0.42);
    box-shadow: 0 0 0 3px rgb(96 165 250 / 0.3);
  }
}
</style>
