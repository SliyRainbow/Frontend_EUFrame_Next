<template>
  <div class="content-cover-scrim" aria-hidden="true" />
</template>

<style scoped>
/* 直接柔化已显示的封面颜色，不读取跨域像素，也不重复加载图片。 */
.content-cover-scrim {
  position: absolute;
  /* The owning cover clips the final composition. Cover fractional pixel
     boundaries without clipping the blur separately from the image. */
  inset: var(--cover-scrim-inset, 0 -1px -1px);
  pointer-events: none;
  background: var(--cover-scrim-background, color-mix(in srgb, var(--ef-content-card-surface) var(--cover-scrim-density, 60%), transparent));
  -webkit-backdrop-filter: var(--cover-scrim-filter, blur(1.25rem) saturate(1.4));
  backdrop-filter: var(--cover-scrim-filter, blur(1.25rem) saturate(1.4));
  -webkit-mask-image: var(--cover-scrim-mask, linear-gradient(180deg, transparent, black 1.5rem));
  mask-image: var(--cover-scrim-mask, linear-gradient(180deg, transparent, black 1.5rem));
}
:global(.dark .content-cover-scrim) { --cover-scrim-density: 70%; }
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .content-cover-scrim { background: var(--cover-scrim-background, color-mix(in srgb, var(--ef-content-card-surface) 80%, transparent)); }
}
</style>
