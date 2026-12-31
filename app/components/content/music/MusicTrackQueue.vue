<script setup lang="ts">
/**
 * 多曲目选集播放列表组件：支持点击切换目标曲目，高亮当前选中项，
 * 并复用公共 `MediaPlayingWave` 组件以纯 CSS 合成层动态音频波形替换选中项序号。
 */
import type { MusicPlayableItem } from '../../../features/content/model/musicDetail'
import MediaPlayingWave from '../../media/MediaPlayingWave.vue'

withDefaults(defineProps<{
  tracks: MusicPlayableItem[]
  activeId: string
  label: string
  /** 列表尺寸规格：内嵌卡片使用 `regular`，全屏沉浸侧栏使用更宽敞的 `large`。 */
  size?: 'regular' | 'large'
}>(), { size: 'regular' })
const emit = defineEmits<{ (e: 'select', trackId: string): void }>()
</script>

<template>
  <ul
    role="list"
    data-testid="music-track-queue"
    class="music-queue"
    :class="`music-queue--${size}`"
    :aria-label="label"
  >
    <li
      v-for="(track, index) in tracks"
      :key="track.id"
      class="music-queue__item"
    >
      <button
        type="button"
        class="music-queue__button"
        :data-testid="`music-queue-item-${index}`"
        :class="{ 'is-active': track.id === activeId }"
        :aria-current="track.id === activeId ? 'true' : undefined"
        @click="emit('select', track.id)"
      >
        <span class="music-queue__number">
          <MediaPlayingWave
            v-if="track.id === activeId"
            :size="size"
            test-id="music-queue-playing-wave"
          />
          <template v-else>{{ index + 1 }}</template>
        </span>
        <span class="music-queue__headline">{{ track.title }}</span>
        <span v-if="track.duration" class="music-queue__duration">{{ track.duration }}</span>
        <md-ripple />
      </button>
    </li>
  </ul>
</template>

<style scoped>
.music-queue {
  display: flex;
  flex-direction: column;
  gap: 0.1875rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.music-queue__item {
  min-width: 0;
}
.music-queue__button {
  position: relative;
  display: flex;
  width: 100%;
  min-width: 0;
  min-height: 46px;
  align-items: center;
  gap: 0.75rem;
  padding: 0 14px 0 12px;
  border-radius: var(--md-sys-shape-medium, 12px);
  background: transparent;
  color: var(--md-sys-color-on-surface);
  font-size: 0.875rem;
  line-height: 1.25rem;
  text-align: start;
  cursor: pointer;
  transition:
    background-color var(--ui-duration-fast, 160ms) var(--md-motion-emphasized),
    color var(--ui-duration-fast, 160ms) var(--md-motion-emphasized);
}
.music-queue__button:hover:not(.is-active) {
  background: var(--md-sys-color-surface-container-highest);
}
.music-queue__button:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}
.music-queue__headline {
  display: block;
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.music-queue__button.is-active {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-weight: 600;
}
.music-queue__number {
  display: inline-grid;
  min-width: 1.5rem;
  flex-shrink: 0;
  place-items: center;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}
.music-queue__button.is-active .music-queue__number { color: var(--md-sys-color-primary); }
.music-queue__duration {
  flex-shrink: 0;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}
.music-queue--large {
  gap: 0.375rem;
}
.music-queue--large .music-queue__button {
  min-height: 54px;
  padding-inline: 16px;
  border-radius: var(--md-sys-shape-large, 16px);
  font-size: 0.9375rem;
}
.music-queue--large .music-queue__number {
  min-width: 1.75rem;
  font-size: 0.8125rem;
}
.music-queue--large .music-queue__duration {
  font-size: 0.8125rem;
}
@media (prefers-reduced-motion: reduce) {
  .music-queue__button {
    transition: none;
  }
}
</style>
