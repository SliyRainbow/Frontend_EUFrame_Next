<script setup lang="ts">
/**
 * 审核与修订面板内联轻量空状态（对齐信息卡「记录」页签视觉规范）：
 * 采用无额外外框包裹的居中语义线框图标与精炼次级文案，避免在已有色调卡片内产生二次套娃。
 */
withDefaults(defineProps<{
  icon: string
  message: string
  /** 子面板（如单集字幕轨、单曲歌词、发行包列表）采用紧凑留白与小号图标 */
  compact?: boolean
}>(), {
  compact: false
})
</script>

<template>
  <div
    :class="[
      'flex flex-col items-center justify-center text-center text-xs text-[var(--md-sys-color-on-surface-variant)]',
      compact ? 'gap-1.5 py-4' : 'gap-2 py-6'
    ]"
  >
    <UIcon :name="icon" :class="['opacity-80', compact ? 'size-5' : 'size-6']" />
    <span>{{ message }}</span>
  </div>
</template>
