<script setup lang="ts">
/**
 * 审核工作台多集视频一体式选集栏：
 * - 紧贴左栏 16:9 播放器底部共处同一张 `surface-container-low` 媒介舞台卡，与前台播放器底栏及游戏/小说/音乐左栏媒介控制保持空间架构统一；
 * - 默认以单行横向胶囊胶片条紧凑呈现（不挤占下方正文阅读视野，切换分集时自动居中跟随），分集较多时支持一键展开多列全集网格与上下集步进；
 * - 若某集视频源缺失或隔离（`!sourceUrl`），直接在对应分集胶囊上标出告警图标，无需审核员盲点排查。
 */
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from '#imports'
import MediaPlayingWave from '../../../media/MediaPlayingWave.vue'
import { useTablist } from '../../../../composables/ui/useTablist'
import type { VideoEpisodeDTO } from '../../../../features/content/model/videoDetail'

const props = withDefaults(defineProps<{
  episodes: VideoEpisodeDTO[]
  idPrefix?: string
  panelId?: string
}>(), {
  idPrefix: undefined,
  panelId: undefined
})

const activeIndex = defineModel<number>({ default: 0 })

const VIDEO_PREVIEW = 'admin.content.review.preview.video'
const EXPAND_THRESHOLD = 4
const { t } = useI18n()

const expanded = ref(false)
const stripRef = ref<HTMLElement | null>(null)

const safeIndex = computed(() => Math.min(Math.max(0, activeIndex.value), Math.max(0, props.episodes.length - 1)))
const currentEpisode = computed(() => props.episodes[safeIndex.value] ?? null)
const canExpand = computed(() => props.episodes.length > EXPAND_THRESHOLD)
const currentSubtitleCount = computed(() => currentEpisode.value?.subtitles?.length ?? 0)

function episodeTitle(item: VideoEpisodeDTO, index: number): string {
  const trimmed = item.title?.trim()
  return trimmed || t(`${VIDEO_PREVIEW}.episodeFallback`, { number: index + 1 })
}

function selectEpisode(index: number) {
  if (index < 0 || index >= props.episodes.length) return
  activeIndex.value = index
}

function stepEpisode(delta: number) {
  selectEpisode(safeIndex.value + delta)
}

const {
  tabId,
  panelId: resolvePanelId,
  tablistAttrs,
  tabAttrs,
  panelAttrs,
  onKeydown: onEpisodesKeydown
} = useTablist<number>({
  keys: () => props.episodes.map((_, index) => index),
  activeKey: safeIndex,
  onSelect: selectEpisode,
  idPrefix: () => props.idPrefix,
  orientation: () => (expanded.value ? 'grid' : 'horizontal'),
  tablistRef: stripRef,
  panelIdFor: props.panelId ? () => props.panelId : undefined,
  isPanelMounted: index => index === safeIndex.value && Boolean(props.panelId || props.idPrefix)
})

defineExpose({
  tabId,
  panelId: resolvePanelId,
  panelAttrs
})

function scrollActiveIntoView() {
  if (expanded.value) return
  const host = stripRef.value
  if (!host || host.scrollWidth <= host.clientWidth) return
  const target = host.querySelector<HTMLElement>(`[data-episode-index="${safeIndex.value}"]`)
  if (!target) return
  const nextLeft = target.offsetLeft - (host.clientWidth - target.offsetWidth) / 2
  host.scrollTo({ left: Math.max(0, nextLeft), behavior: 'smooth' })
}

watch([safeIndex, expanded], () => {
  if (!expanded.value) {
    void nextTick(scrollActiveIntoView)
  }
})
</script>

<!-- Material Web components use native named slots. -->
<template>
  <div
    v-if="episodes.length > 1"
    class="review-video-episodes"
    data-testid="review-episodes"
  >
    <div class="review-video-episodes__header">
      <div class="review-video-episodes__status">
        <UIcon name="i-lucide-list-video" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
        <span class="review-video-episodes__heading">{{ t(`${VIDEO_PREVIEW}.episodesTitle`) }}</span>
        <span class="review-video-episodes__progress">{{ safeIndex + 1 }} / {{ episodes.length }}</span>
        <span v-if="currentEpisode" class="review-video-episodes__current" :title="episodeTitle(currentEpisode, safeIndex)">
          {{ episodeTitle(currentEpisode, safeIndex) }}
        </span>
        <span v-if="currentSubtitleCount > 0" class="review-video-episodes__sub-pill">
          <UIcon name="i-lucide-captions" class="size-3" />
          {{ t(`${VIDEO_PREVIEW}.subtitlesCount`, { count: currentSubtitleCount }) }}
        </span>
      </div>

      <div class="review-video-episodes__controls">
        <md-icon-button
          type="button"
          class="review-video-episodes__step"
          data-testid="review-episode-prev"
          :aria-label="t(`${VIDEO_PREVIEW}.prevEpisode`)"
          :title="t(`${VIDEO_PREVIEW}.prevEpisode`)"
          :disabled="safeIndex <= 0 || undefined"
          @click="stepEpisode(-1)"
        >
          <UIcon name="i-lucide-chevron-left" class="size-4" />
        </md-icon-button>
        <md-icon-button
          type="button"
          class="review-video-episodes__step"
          data-testid="review-episode-next"
          :aria-label="t(`${VIDEO_PREVIEW}.nextEpisode`)"
          :title="t(`${VIDEO_PREVIEW}.nextEpisode`)"
          :disabled="safeIndex >= episodes.length - 1 || undefined"
          @click="stepEpisode(1)"
        >
          <UIcon name="i-lucide-chevron-right" class="size-4" />
        </md-icon-button>

        <md-text-button
          v-if="canExpand"
          type="button"
          trailing-icon
          class="review-video-episodes__expand"
          data-testid="review-episodes-expand"
          :aria-expanded="expanded ? 'true' : 'false'"
          @click="expanded = !expanded"
        >
          {{ expanded ? t(`${VIDEO_PREVIEW}.collapseList`) : t(`${VIDEO_PREVIEW}.expandAll`) }}
          <UIcon
            slot="icon"
            name="i-lucide-chevron-down"
            :class="['size-3.5 review-video-episodes__chevron', { 'review-video-episodes__chevron--open': expanded }]"
          />
        </md-text-button>
      </div>
    </div>

    <div
      ref="stripRef"
      v-bind="tablistAttrs"
      :aria-label="t(`${VIDEO_PREVIEW}.episodesTitle`)"
      :class="expanded ? 'review-video-episodes__grid' : 'review-video-episodes__strip'"
      @keydown="onEpisodesKeydown"
    >
      <component
        :is="index === safeIndex ? 'md-filled-tonal-button' : 'md-text-button'"
        v-for="(item, index) in episodes"
        :key="item.id || `ep-${index}`"
        type="button"
        v-bind="tabAttrs(index)"
        data-testid="video-episode-item"
        :data-episode-index="index"
        :aria-current="index === safeIndex ? 'true' : undefined"
        :title="`${index + 1}. ${episodeTitle(item, index)}${item.duration ? ` (${item.duration})` : ''}`"
        :class="[
          'review-video-episodes__item',
          index === safeIndex && 'review-video-episodes__item--active',
          !item.sourceUrl && 'review-video-episodes__item--missing',
          expanded && 'review-video-episodes__item--grid'
        ]"
        @click="selectEpisode(index)"
      >
        <span class="review-video-episodes__item-inner">
          <MediaPlayingWave
            v-if="index === safeIndex"
            size="compact"
            test-id="video-episode-playing-wave"
            class="shrink-0"
          />
          <span class="review-video-episodes__code">P{{ index + 1 }}</span>
          <span class="review-video-episodes__title">{{ episodeTitle(item, index) }}</span>
          <UIcon
            v-if="!item.sourceUrl"
            name="i-lucide-triangle-alert"
            class="size-3.5 shrink-0 text-[var(--md-sys-color-error)]"
          />
          <span v-else-if="item.duration" class="review-video-episodes__duration">{{ item.duration }}</span>
        </span>
      </component>
    </div>
  </div>
</template>

<style scoped>
.review-video-episodes {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  gap: 6px;
  padding-top: 8px;
  padding-bottom: 12px;
  background: var(--md-sys-color-surface-container-low);
}

.review-video-episodes__header {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-inline: 16px 12px;
}

.review-video-episodes__status {
  display: flex;
  min-width: 0;
  flex: 1 1 auto;
  align-items: center;
  gap: 7px;
}

.review-video-episodes__heading {
  flex-shrink: 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--md-sys-color-on-surface);
}

.review-video-episodes__progress {
  display: inline-flex;
  flex-shrink: 0;
  height: 20px;
  align-items: center;
  border-radius: 9999px;
  padding-inline: 8px;
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.review-video-episodes__current {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--md-sys-color-on-surface-variant);
}

.review-video-episodes__current::before {
  content: '·';
  margin-right: 6px;
  opacity: 0.6;
}

.review-video-episodes__sub-pill {
  display: inline-flex;
  flex-shrink: 0;
  height: 20px;
  align-items: center;
  gap: 4px;
  border-radius: 9999px;
  padding-inline: 8px;
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.review-video-episodes__controls {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 2px;
}

.review-video-episodes__step {
  --md-icon-button-state-layer-width: 32px;
  --md-icon-button-state-layer-height: 32px;
}

.review-video-episodes__expand {
  min-width: 0;
  margin-left: 2px;
  --md-text-button-container-height: 30px;
  --md-text-button-leading-space: 10px;
  --md-text-button-trailing-space: 10px;
  --md-text-button-with-trailing-icon-leading-space: 10px;
  --md-text-button-with-trailing-icon-trailing-space: 8px;
  --md-text-button-label-text-size: 12px;
  --md-text-button-label-text-color: var(--md-sys-color-on-surface-variant);
}

.review-video-episodes__chevron {
  transition: transform var(--ui-duration-standard, 240ms) var(--md-motion-emphasized);
}

.review-video-episodes__chevron--open {
  transform: rotate(180deg);
}

.review-video-episodes__strip {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
  overflow-x: auto;
  padding: 2px 16px;
  scrollbar-width: none;
}

.review-video-episodes__strip::-webkit-scrollbar {
  display: none;
}

.review-video-episodes__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(12.25rem, 1fr));
  gap: 8px;
  max-height: 236px;
  overflow-y: auto;
  padding: 2px 16px;
}

.review-video-episodes__item {
  flex: 0 0 auto;
  min-width: 0;
  border-radius: 12px;
  background: var(--md-sys-color-surface-container);
  --md-filled-tonal-button-container-height: 38px;
  --md-filled-tonal-button-container-shape: 12px;
  --md-filled-tonal-button-leading-space: 12px;
  --md-filled-tonal-button-trailing-space: 12px;
  --md-filled-tonal-button-label-text-size: 12.5px;
  --md-text-button-container-height: 38px;
  --md-text-button-container-shape: 12px;
  --md-text-button-leading-space: 12px;
  --md-text-button-trailing-space: 12px;
  --md-text-button-label-text-size: 12.5px;
  --md-text-button-label-text-color: var(--md-sys-color-on-surface);
  --md-text-button-hover-label-text-color: var(--md-sys-color-on-surface);
  --md-text-button-hover-state-layer-color: var(--md-sys-color-on-surface);
}

.review-video-episodes__item--active {
  background: transparent;
}

.review-video-episodes__item--grid {
  width: 100%;
}

.review-video-episodes__item-inner {
  display: inline-flex;
  max-width: 14rem;
  min-width: 0;
  align-items: center;
  gap: 6px;
}

.review-video-episodes__item--grid .review-video-episodes__item-inner {
  width: 100%;
  max-width: 100%;
}

.review-video-episodes__code {
  flex-shrink: 0;
  font-size: 11.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  opacity: 0.78;
}

.review-video-episodes__item--active .review-video-episodes__code {
  opacity: 1;
}

.review-video-episodes__title {
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
  font-weight: 500;
}

.review-video-episodes__item--active .review-video-episodes__title {
  font-weight: 600;
}

.review-video-episodes__duration {
  flex-shrink: 0;
  margin-left: 2px;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  opacity: 0.65;
}

@media (prefers-reduced-motion: reduce) {
  .review-video-episodes__chevron {
    transition: none;
  }
}

@media (max-width: 760px) {
  .review-video-episodes__header {
    padding-inline: 12px 8px;
  }

  .review-video-episodes__current,
  .review-video-episodes__sub-pill {
    display: none;
  }

  .review-video-episodes__strip,
  .review-video-episodes__grid {
    padding-inline: 12px;
  }

  .review-video-episodes__grid {
    grid-template-columns: repeat(auto-fill, minmax(9.75rem, 1fr));
  }
}
</style>
