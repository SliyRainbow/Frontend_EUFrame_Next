<template>
  <div class="content-cover-toolbar">
    <div class="content-cover-toolbar__tags">
      <slot />
    </div>
    <slot name="action" />
  </div>
</template>

<style scoped>
.content-cover-toolbar {
  display: grid;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  column-gap: 0.75rem;
}
.content-cover-toolbar__tags { min-width: 0; padding-block: 0.5rem; pointer-events: auto; }
.content-cover-toolbar__tags:empty { display: none; }
:slotted(.ui-carousel-action) { grid-column: 2; justify-self: end; align-self: start; }
.content-cover-toolbar:has([data-expanded='true']) {
  grid-template-columns: minmax(0, 1fr);
  row-gap: 0.5rem;
}
.content-cover-toolbar:has([data-expanded='true']) .content-cover-toolbar__tags {
  grid-column: 1 / -1;
  grid-row: 2;
  padding-block: 0;
}
.content-cover-toolbar:has([data-expanded='true']) :slotted(.ui-carousel-action) {
  grid-column: 1 / -1;
  grid-row: 1;
}
@container (max-width: 39.999rem) {
  .content-cover-toolbar { grid-template-columns: minmax(0, 1fr); column-gap: 0; }
  .content-cover-toolbar__tags { padding-block: 0; }
  .content-cover-toolbar:has([data-expanded='true']) { row-gap: 0; }
  .content-cover-toolbar:has([data-expanded='true']) .content-cover-toolbar__tags { grid-row: 1; }
}
</style>
