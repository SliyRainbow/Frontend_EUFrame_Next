<script setup lang="ts">
/** 文学卡片按自身宽度调整布局，与骨架共用封面比例和宽度断点。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { safeImageUrl } from '../../../utils/safeUrl'
import { vImageFailure } from '../../../utils/imageFailure'
import type { LiteratureBookData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'
import ContentCardTags from '../common/ContentCardTags.vue'
import ContentCardSummary from '../common/ContentCardSummary.vue'

const props = withDefaults(defineProps<{ data: LiteratureBookData, rank?: number }>(), { rank: 0 })
const { t } = useI18n()

const coverFailed = ref(false)
const avatarFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
watch(() => props.data.avatarUrl, () => { avatarFailed.value = false })

const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
const avatarUrl = computed(() => safeImageUrl(props.data.avatarUrl))
const hasAvatar = computed(() => Boolean(avatarUrl.value && !avatarFailed.value))

const readingTimeText = computed(() => {
  const minutes = props.data.readingMinutes
  if (!minutes || minutes <= 0) return ''
  if (minutes < 60) return t('pages.literature.readingMinutes', { count: minutes })
  return t('pages.literature.readingHours', { count: (minutes / 60).toFixed(1).replace(/\.0$/, '') })
})

const detailHref = computed(() => `/literature/${encodeURIComponent(props.data.id)}`)
</script>

<template>
  <div
    data-testid="literature-book-card"
    class="literature-book-card group relative block min-w-0 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] p-3"
  >
    <NuxtLink data-testid="literature-book-card-link" :to="detailHref" :aria-label="data.title" class="absolute inset-0 z-10 rounded-[inherit] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400" />
    <div class="literature-book-card__layout">
      <div
        data-testid="literature-book-card-cover"
        class="literature-book-card__cover relative self-start overflow-hidden bg-[var(--ef-content-card-media)] ring-1 ring-inset ring-black/6 dark:ring-white/8"
      >
        <img
          v-if="hasCover"
          v-image-failure="() => { coverFailed = true }"
          decoding="async"
          class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02] motion-reduce:transition-none"
          :src="coverUrl"
          :alt="data.title"
          loading="lazy"
        >
        <ContentCoverPlaceholder v-else kind="literature" :title="data.title" />
        <span
          v-if="rank"
          data-testid="literature-book-card-rank"
          class="absolute left-1.5 top-1.5 rounded-[20px] bg-[var(--md-sys-color-surface-container-lowest)] px-2 py-1 text-[11px] font-black tabular-nums text-[var(--md-sys-color-on-surface)] backdrop-blur"
        >{{ String(rank).padStart(2, '0') }}</span>
      </div>

      <div class="flex min-w-0 flex-1 flex-col gap-1">
        <h3
          data-testid="literature-book-card-title"
          :title="data.title"
          class="min-w-0 truncate text-sm font-semibold leading-5 text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
        >
          {{ data.title }}
        </h3>

        <ContentCardSummary data-testid="literature-book-card-summary" :text="data.summary" />

        <div v-if="data.words || readingTimeText" data-testid="literature-book-card-facts" class="flex min-w-0 flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
          <span
            v-if="data.words"
            class="inline-flex min-w-0 max-w-full items-center gap-1"
          >
            <UIcon name="i-lucide-file-text" class="size-3 shrink-0" />
            <span class="truncate tabular-nums">{{ data.words }}</span>
          </span>
          <span
            v-if="readingTimeText"
            class="inline-flex min-w-0 max-w-full items-center gap-1"
          >
            <UIcon name="i-lucide-clock-3" class="size-3 shrink-0" />
            <span class="truncate tabular-nums">{{ readingTimeText }}</span>
          </span>
        </div>
        <ContentCardTags :tags="data.tags" class="mt-1.5" />

        <div
          data-testid="literature-book-card-meta"
          class="literature-book-card__meta mt-auto min-w-0 pt-0.5 text-[11px] text-slate-500 dark:text-slate-400"
        >
          <span data-testid="literature-book-card-author" :title="data.author" class="flex min-w-0 items-center gap-1.5">
            <img
              v-if="hasAvatar"
              v-image-failure="() => { avatarFailed = true }"
              decoding="async"
              data-testid="literature-book-card-avatar"
              class="size-5 shrink-0 rounded-full object-cover"
              :src="avatarUrl"
              :alt="data.author"
              loading="lazy"
            >
            <span
              v-else
              data-testid="literature-book-card-avatar-fallback"
              role="img"
              :aria-label="data.author"
              class="grid size-5 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
            >
              <UIcon name="i-lucide-user" class="size-3" aria-hidden="true" />
            </span>
            <span data-testid="literature-book-card-author-name" class="literature-book-card__author-name min-w-0 truncate">{{ data.author }}</span>
          </span>
          <span data-testid="literature-book-card-stats" class="inline-flex shrink-0 items-center justify-self-end gap-2 text-slate-400 dark:text-slate-500">
            <span class="inline-flex min-w-0 items-center gap-1">
              <UIcon name="i-lucide-eye" class="size-3 shrink-0" />
              <span class="truncate tabular-nums">{{ data.views }}</span>
            </span>
            <span class="inline-flex min-w-0 items-center gap-1">
              <UIcon name="i-lucide-heart" class="size-3 shrink-0" />
              <span class="truncate tabular-nums">{{ data.likes }}</span>
            </span>
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<style src="../../../assets/css/literature-book-card.css" />
