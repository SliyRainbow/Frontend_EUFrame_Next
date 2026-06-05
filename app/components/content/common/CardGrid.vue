<script setup lang="ts" generic="T">
defineProps<{ items: T[] }>()
</script>

<template>
  <div data-testid="card-grid" class="mx-auto max-w-3xl space-y-3">
    <template v-for="(item, idx) in items" :key="(item as { id?: string }).id ?? idx">
      <slot :item="item" :index="idx" />
    </template>
  </div>
</template>
