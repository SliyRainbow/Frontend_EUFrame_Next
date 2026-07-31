<script setup lang="ts">
withDefaults(defineProps<{
  pageTestId: string
  mainTestId?: string
  sidebarTestId?: string
  sidebarClass?: string
}>(), {
  mainTestId: undefined,
  sidebarTestId: undefined,
  sidebarClass: ''
})
</script>

<template>
  <div :data-testid="pageTestId" class="grid gap-6 pb-28 lg:grid-cols-[5.5rem_minmax(0,1fr)_20rem] lg:pb-0">
    <aside class="order-2 lg:order-1">
      <slot name="actions" />
    </aside>

    <main :data-testid="mainTestId" class="order-1 min-w-0 space-y-5 lg:order-2">
      <slot />
    </main>

    <aside :data-testid="sidebarTestId" :class="['order-3 space-y-5 lg:pt-10', sidebarClass]">
      <slot name="sidebar" />
    </aside>
  </div>
</template>
