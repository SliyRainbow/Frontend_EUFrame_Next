<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { LiteratureDetailDTO } from '../../../features/content/model/literature-detail'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'

const props = defineProps<{ detail: LiteratureDetailDTO }>()
const { locale, t } = useI18n()
const coverFailed = ref(false)
const coverUrl = computed(() => safeImageUrl(props.detail.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
const formattedWords = computed(() => new Intl.NumberFormat(locale.value).format(props.detail.wordCount))
watch(coverUrl, () => { coverFailed.value = false })
</script>

<template>
  <header
    data-testid="literature-reading-hero"
    class="grid gap-6 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:p-6"
  >
    <div data-testid="literature-detail-cover" class="relative mx-auto aspect-[3/4] w-36 overflow-hidden rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-high)] sm:mx-0 sm:w-40">
      <img v-if="hasCover" :src="coverUrl" :alt="detail.title" class="size-full object-cover" @error="coverFailed = true">
      <ContentCoverPlaceholder v-else kind="literature" :title="detail.title" />
      <span class="pointer-events-none absolute inset-y-0 left-0 w-1 bg-black/20" aria-hidden="true" />
    </div>

    <div class="flex min-w-0 flex-col justify-center">
      <div class="mb-3 flex flex-wrap items-center gap-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">
        <span class="inline-flex items-center gap-1.5"><UIcon name="i-lucide-book-open" class="size-4" />{{ t('literature.detail.type') }}</span>
        <span v-if="detail.publishedAt" aria-hidden="true">·</span>
        <time v-if="detail.publishedAt">{{ detail.publishedAt }}</time>
      </div>
      <h1 data-testid="literature-detail-title" class="text-2xl font-bold leading-tight text-[var(--md-sys-color-on-surface)] sm:text-3xl">{{ detail.title }}</h1>
      <p v-if="detail.summary" data-testid="literature-detail-summary" class="mt-3 line-clamp-4 text-sm leading-6 text-[var(--md-sys-color-on-surface-variant)]">{{ detail.summary }}</p>

      <dl class="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        <div><dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('literature.detail.words') }}</dt><dd class="mt-1 font-semibold tabular-nums">{{ formattedWords }}</dd></div>
        <div><dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('literature.detail.readingTime') }}</dt><dd class="mt-1 font-semibold tabular-nums">{{ t('literature.detail.minutes', { count: detail.readingMinutes }) }}</dd></div>
        <div><dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('literature.detail.reads') }}</dt><dd class="mt-1 font-semibold tabular-nums">{{ detail.views }}</dd></div>
        <div><dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('literature.detail.likes') }}</dt><dd class="mt-1 font-semibold tabular-nums">{{ detail.likes }}</dd></div>
      </dl>

      <div v-if="detail.tags.length" class="mt-5 flex flex-wrap gap-2">
        <md-assist-chip v-for="tag in detail.tags" :key="tag" :label="tag" />
      </div>
    </div>
  </header>
</template>
