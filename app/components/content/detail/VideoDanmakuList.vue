<script setup lang="ts">
/**
 * Collapsible Danmaku List panel for the video detail sidebar.
 * Loads cursor-paginated historical danmaku lazily when expanded and emits `seek` on row click.
 */
import { toRef } from 'vue'
import { useI18n } from '#imports'
import { useVideoDanmakuList } from '../../../composables/content/useVideoDanmakuList'
import { formatDanmakuTime } from '../../../features/content/model/danmakuPreferences'
import LoadErrorState from '../../ui/LoadErrorState.vue'

const props = defineProps<{
  episodeId: string
  apiBase?: string
}>()

const emit = defineEmits<{
  (e: 'seek', seconds: number): void
}>()

const { t } = useI18n()
const {
  expanded,
  items,
  hasMore,
  loading,
  loadingMore,
  error,
  loadMoreError,
  toggleExpanded,
  loadMore,
  retry
} = useVideoDanmakuList(toRef(props, 'episodeId'), {
  baseURL: props.apiBase
})
</script>

<template>
  <section
    data-testid="video-danmaku-list"
    class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5"
  >
    <button
      data-testid="danmaku-list-toggle"
      type="button"
      :aria-expanded="expanded"
      class="danmaku-list-header flex w-full items-center justify-between gap-3 rounded-lg text-left transition"
      @click="toggleExpanded"
    >
      <span class="flex min-w-0 items-center gap-2">
        <UIcon name="i-lucide-messages-square" class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
        <h2 class="truncate text-base font-bold text-[var(--md-sys-color-on-surface)]">
          {{ t('video.detail.danmakuList.title') }}
        </h2>
        <span
          v-if="items.length > 0"
          data-testid="danmaku-list-count"
          class="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]"
        >({{ items.length }})</span>
      </span>
      <UIcon
        :name="expanded ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
        class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]"
      />
    </button>

    <div v-if="expanded" data-testid="danmaku-list-body" class="mt-3">
      <div
        v-if="loading && items.length === 0"
        data-testid="danmaku-list-loading"
        class="flex items-center justify-center gap-2 py-6 text-xs text-[var(--md-sys-color-on-surface-variant)]"
      >
        <UIcon name="i-lucide-loader-2" class="size-4 animate-spin" />
        <span>{{ t('video.detail.danmakuList.loading') }}</span>
      </div>

      <LoadErrorState
        v-else-if="error && items.length === 0"
        compact
        :pending="loading"
        :message="t('video.detail.danmakuList.loadFailed')"
        retry-test-id="danmaku-list-retry"
        @retry="retry"
      />

      <p
        v-else-if="items.length === 0"
        data-testid="danmaku-list-empty"
        class="py-6 text-center text-xs text-[var(--md-sys-color-on-surface-variant)]"
      >
        {{ t('video.detail.danmakuList.empty') }}
      </p>

      <div v-else class="space-y-2">
        <div class="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-2 px-2 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
          <span>{{ t('video.detail.danmakuList.timeColumn') }}</span>
          <span>{{ t('video.detail.danmakuList.contentColumn') }}</span>
        </div>

        <ul class="max-h-80 space-y-1 overflow-y-auto pr-0.5">
          <li v-for="(item, index) in items" :key="`${item.time}-${index}`">
            <button
              data-testid="danmaku-list-item"
              type="button"
              :aria-label="t('video.detail.danmakuList.seekAria', { time: formatDanmakuTime(item.time), text: item.text })"
              class="danmaku-list-row grid w-full grid-cols-[3.5rem_minmax(0,1fr)] items-baseline gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition"
              @click="emit('seek', item.time)"
            >
              <span class="font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                {{ formatDanmakuTime(item.time) }}
              </span>
              <span class="min-w-0 truncate text-[var(--md-sys-color-on-surface)]" :title="item.text">
                {{ item.text }}
              </span>
            </button>
          </li>
        </ul>

        <div v-if="loadMoreError" data-testid="danmaku-list-load-more-error" class="flex items-center justify-between gap-2 rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 py-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <span>{{ t('video.detail.danmakuList.loadMoreFailed') }}</span>
          <button
            data-testid="danmaku-list-retry-more"
            type="button"
            :disabled="loadingMore"
            class="font-semibold text-[var(--md-sys-color-primary)] hover:underline disabled:opacity-50"
            @click="retry"
          >
            {{ t('video.detail.retry') }}
          </button>
        </div>

        <button
          v-else-if="hasMore"
          data-testid="danmaku-list-load-more"
          type="button"
          :disabled="loadingMore"
          class="danmaku-list-load-more flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition disabled:opacity-50"
          @click="loadMore"
        >
          <UIcon v-if="loadingMore" name="i-lucide-loader-2" class="size-3.5 animate-spin" />
          <span>{{ loadingMore ? t('video.detail.danmakuList.loading') : t('video.detail.danmakuList.loadMore') }}</span>
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.danmaku-list-header:focus-visible,
.danmaku-list-row:focus-visible,
.danmaku-list-load-more:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}
.danmaku-list-row:hover {
  background: var(--md-sys-color-surface-container-high);
}
.danmaku-list-load-more {
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface-variant);
}
.danmaku-list-load-more:hover:not(:disabled) {
  background: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-on-surface);
}
</style>
