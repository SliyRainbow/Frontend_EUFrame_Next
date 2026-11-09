<script setup lang="ts">
/** 文学卡片按自身宽度调整布局，与骨架共用封面比例和宽度断点。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { LiteratureBookData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'

const props = withDefaults(defineProps<{ data: LiteratureBookData; rank?: number }>(), { rank: 0 })
const { t } = useI18n()

const coverFailed = ref(false)
const avatarFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
watch(() => props.data.avatarUrl, () => { avatarFailed.value = false })

const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
const avatarUrl = computed(() => safeImageUrl(props.data.avatarUrl))
const hasAvatar = computed(() => Boolean(avatarUrl.value && !avatarFailed.value))

const visibleTags = computed(() => props.data.tags.slice(0, 3))
const detailHref = computed(() => `/literature/${encodeURIComponent(props.data.id)}`)
</script>

<template>
  <NuxtLink
    data-testid="literature-book-card"
    :to="detailHref"
    :aria-label="data.title"
    class="literature-book-card group block min-w-0 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
  >
    <div class="literature-book-card__layout">
      <div
        data-testid="literature-book-card-cover"
        class="literature-book-card__cover relative self-start overflow-hidden bg-[var(--ef-content-card-media)] ring-1 ring-slate-100 dark:ring-slate-800"
      >
        <img
          v-if="hasCover"
          class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02] motion-reduce:transition-none"
          :src="coverUrl"
          :alt="data.title"
          loading="lazy"
          @error="coverFailed = true"
        >
        <ContentCoverPlaceholder v-else kind="literature" :title="data.title" />
        <span
          v-if="rank"
          data-testid="literature-book-card-rank"
          class="absolute left-1.5 top-1.5 rounded-[20px] bg-[var(--md-sys-color-surface-container-lowest)] px-2 py-1 text-[11px] font-black tabular-nums text-[var(--md-sys-color-on-surface)] backdrop-blur"
        >{{ String(rank).padStart(2, '0') }}</span>
      </div>

      <div class="flex min-w-0 flex-1 flex-col gap-2">
        <h3
          data-testid="literature-book-card-title"
          class="line-clamp-2 break-words text-sm font-semibold leading-snug text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
        >{{ data.title }}</h3>

        <p
          v-if="data.summary"
          data-testid="literature-book-card-summary"
          class="line-clamp-2 break-words text-xs leading-relaxed text-slate-500 dark:text-slate-400"
        >{{ data.summary }}</p>

        <div v-if="data.words || data.readingMinutes > 0" data-testid="literature-book-card-facts" class="flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
          <span
            v-if="data.words"
            class="inline-flex min-w-0 max-w-full items-center gap-1"
          >
            <UIcon name="i-lucide-file-text" class="size-3 shrink-0" />
            <span class="truncate tabular-nums">{{ data.words }}</span>
          </span>
          <span
            v-if="data.readingMinutes > 0"
            class="inline-flex min-w-0 max-w-full items-center gap-1"
          >
            <UIcon name="i-lucide-clock-3" class="size-3 shrink-0" />
            <span class="truncate tabular-nums">{{ t('pages.literature.readingMinutes', { count: data.readingMinutes }) }}</span>
          </span>
        </div>
        <div v-if="visibleTags.length" data-testid="literature-book-card-tags" class="flex max-h-[2.875rem] flex-wrap gap-1.5 overflow-hidden">
          <span
            v-for="tag in visibleTags"
            :key="tag"
            class="max-w-full truncate rounded bg-slate-100 px-1.5 py-0.5 text-[11px] leading-4 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
          >{{ tag }}</span>
        </div>

        <div
          data-testid="literature-book-card-meta"
          class="literature-book-card__meta mt-auto min-w-0 border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400"
        >
          <span data-testid="literature-book-card-author" :title="data.author" class="flex min-w-0 items-center gap-1.5">
            <img
              v-if="hasAvatar"
              data-testid="literature-book-card-avatar"
              class="size-5 shrink-0 rounded-full object-cover"
              :src="avatarUrl"
              :alt="data.author"
              loading="lazy"
              @error="avatarFailed = true"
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
          <span data-testid="literature-book-card-stats" class="inline-flex min-w-0 max-w-full items-center justify-self-end gap-3 text-slate-400 dark:text-slate-500">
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
  </NuxtLink>
</template>

<style src="../../../assets/css/literature-book-card.css" />
