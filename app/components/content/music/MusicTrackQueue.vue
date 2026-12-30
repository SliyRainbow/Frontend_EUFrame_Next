<script setup lang="ts">
/**
 * 多曲目选集播放列表组件：支持点击切换目标曲目，高亮当前选中项，
 * 并复用公共 `MediaPlayingWave` 组件以纯 CSS 合成层动态音频波形替换选中项序号。
 */
import type { MusicPlayableItem } from '../../../features/content/model/musicDetail'
import { useMaterialWebGroups } from '../../../composables/ui/useMaterialWebGroups'
import MediaPlayingWave from '../../media/MediaPlayingWave.vue'

withDefaults(defineProps<{
  tracks: MusicPlayableItem[]
  activeId: string
  label: string
  /** 列表尺寸规格：内嵌卡片使用 `regular`，全屏沉浸侧栏使用更宽敞的 `large`。 */
  size?: 'regular' | 'large'
}>(), { size: 'regular' })
const emit = defineEmits<{ (e: 'select', trackId: string): void }>()
useMaterialWebGroups(['list'])
</script>

<template>
  <md-list data-testid="music-track-queue" class="music-queue" :class="`music-queue--${size}`" :aria-label="label">
    <md-list-item
      v-for="(track, index) in tracks"
      :key="track.id"
      type="button"
      :data-testid="`music-queue-item-${index}`"
      :class="{ 'is-active': track.id === activeId }"
      :aria-current="track.id === activeId ? 'true' : undefined"
      @click="emit('select', track.id)"
    >
      <span slot="start" class="music-queue__number">
        <MediaPlayingWave
          v-if="track.id === activeId"
          :size="size"
          test-id="music-queue-playing-wave"
        />
        <template v-else>{{ index + 1 }}</template>
      </span>
      <span slot="headline" class="music-queue__headline">{{ track.title }}</span>
      <span v-if="track.duration" slot="end" class="music-queue__duration">{{ track.duration }}</span>
    </md-list-item>
  </md-list>
</template>

<style scoped>
.music-queue {
  display: flex;
  flex-direction: column;
  gap: 0.1875rem;
  --md-list-container-color: transparent;
  padding: 0;
}
.music-queue md-list-item {
  --md-list-item-one-line-container-height: 46px;
  --md-list-item-leading-space: 12px;
  --md-list-item-trailing-space: 14px;
  --md-list-item-label-text-color: var(--md-sys-color-on-surface);
  border-radius: var(--md-sys-shape-medium, 12px);
}
.music-queue__headline {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.music-queue md-list-item.is-active {
  --md-list-item-label-text-color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
  font-weight: 600;
}
.music-queue__number {
  display: inline-grid;
  min-width: 1.5rem;
  place-items: center;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}
.music-queue md-list-item.is-active .music-queue__number { color: var(--md-sys-color-primary); }
.music-queue__duration {
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}
.music-queue--large {
  gap: 0.375rem;
}
.music-queue--large md-list-item {
  --md-list-item-one-line-container-height: 54px;
  --md-list-item-leading-space: 16px;
  --md-list-item-trailing-space: 16px;
  --md-list-item-label-text-size: 0.9375rem;
  border-radius: var(--md-sys-shape-large, 16px);
}
.music-queue--large .music-queue__number {
  min-width: 1.75rem;
  font-size: 0.8125rem;
}
.music-queue--large .music-queue__duration {
  font-size: 0.8125rem;
}
</style>
