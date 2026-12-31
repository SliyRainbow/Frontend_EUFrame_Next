<template>
  <dl class="content-metric-grid">
    <slot />
  </dl>
</template>

<style scoped>
/* 前置声明全局级联层顺序并归入标准 components 层，确保既高于 base 重置又允许外部 utilities 覆盖。 */
@layer theme, base, components, utilities;
@layer components {
  .content-metric-grid { display: grid; min-width: 0; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; }
  :slotted(div) { min-width: 0; padding: 0.5rem 0.75rem; border-radius: var(--md-sys-shape-large); background: var(--md-sys-color-surface-container-high); }
}
</style>
