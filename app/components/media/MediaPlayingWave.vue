<script setup lang="ts">
/**
 * 媒体列表当前播放/选中项动态四柱音频波形指示器。
 *
 * 供视频选集列表（`VideoEpisodeList`）与音乐曲目队列（`MusicTrackQueue`）跨模块复用：
 * - 采用纯 HTML 盒模型（`<span>` + `<i>`）配合合成器线程 `transform: scaleY()` 驱动跳动，
 *   避免 SVG 子节点 `fill-box` 逐帧触发主线程光栅重绘；
 * - 天然继承父级 `currentColor` 语义色，并在 `prefers-reduced-motion: reduce` 下自动静止。
 */
withDefaults(defineProps<{
  /** 波形容器规格：网格紧凑角标用 `compact`，常规行内列表用 `regular`，全屏大字号列表用 `large`。 */
  size?: 'compact' | 'regular' | 'large'
  /** 可选测试标识，便于各业务列表按需挂载专属断言锚点。 */
  testId?: string
}>(), {
  size: 'regular',
  testId: undefined
})
</script>

<template>
  <span
    :data-testid="testId"
    class="media-playing-wave"
    :class="`media-playing-wave--${size}`"
    aria-hidden="true"
  >
    <i class="media-playing-wave__bar media-playing-wave__bar--1" />
    <i class="media-playing-wave__bar media-playing-wave__bar--2" />
    <i class="media-playing-wave__bar media-playing-wave__bar--3" />
    <i class="media-playing-wave__bar media-playing-wave__bar--4" />
  </span>
</template>

<style scoped>
.media-playing-wave {
  display: inline-flex;
  width: 0.875rem;
  height: 0.875rem;
  flex-shrink: 0;
  align-items: flex-end;
  justify-content: space-between;
}
.media-playing-wave--compact {
  width: 0.875rem;
  height: 0.75rem;
}
.media-playing-wave--large {
  width: 1rem;
  height: 1rem;
}
.media-playing-wave__bar {
  display: block;
  width: 2px;
  border-radius: 1px;
  background: currentColor;
  transform-origin: center bottom;
  will-change: transform;
  animation: media-playing-wave-bounce 0.8s ease-in-out infinite;
}
.media-playing-wave__bar--1 { height: 65%; }
.media-playing-wave__bar--2 { height: 100%; animation-delay: 0.2s; }
.media-playing-wave__bar--3 { height: 80%; animation-delay: 0.4s; }
.media-playing-wave__bar--4 { height: 58%; animation-delay: 0.6s; }
@keyframes media-playing-wave-bounce {
  0%, 100% { transform: scaleY(0.36); }
  50% { transform: scaleY(1); }
}
@media (prefers-reduced-motion: reduce) {
  .media-playing-wave__bar {
    animation: none;
  }
}
</style>
