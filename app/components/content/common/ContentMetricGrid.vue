<template>
  <dl class="content-metric-grid"><slot /></dl>
</template>

<style scoped>
@layer app-components {
  .content-metric-grid { display: grid; min-width: 0; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; }
  :slotted(div) { min-width: 0; padding: 0.5rem 0.75rem; border-radius: var(--md-sys-shape-large); background: var(--md-sys-color-surface-container-high); }
}
</style>
