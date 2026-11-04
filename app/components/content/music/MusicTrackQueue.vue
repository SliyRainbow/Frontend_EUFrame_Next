<script setup lang="ts">
/** 专辑的播放列表：点哪首放哪首；当前一首高亮，真在放时序号换成均衡器图标。 */
import type { MusicPlayableItem } from '../../../features/content/model/music-detail'

defineProps<{ tracks: MusicPlayableItem[]; activeId: string; playing: boolean; label: string }>()
const emit = defineEmits<{ (e: 'select', trackId: string): void }>()
</script>

<template>
  <!-- eslint-disable vue/no-deprecated-slot-attribute -->
  <md-list data-testid="music-track-queue" class="music-queue" :aria-label="label">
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
        <UIcon v-if="playing && track.id === activeId" name="i-mdi-equalizer" class="size-4" />
        <template v-else>{{ index + 1 }}</template>
      </span>
      <span slot="headline">{{ track.title }}</span>
      <span v-if="track.duration" slot="end" class="music-queue__duration">{{ track.duration }}</span>
    </md-list-item>
  </md-list>
</template>

<style scoped>
.music-queue { --md-list-container-color: transparent; padding: 0; }
.music-queue md-list-item {
  --md-list-item-one-line-container-height: 44px;
  --md-list-item-label-text-color: var(--md-sys-color-on-surface);
  border-radius: var(--md-sys-shape-medium, 12px);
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
.music-queue__duration { color: var(--md-sys-color-on-surface-variant); font-size: 0.75rem; font-variant-numeric: tabular-nums; }
</style>
