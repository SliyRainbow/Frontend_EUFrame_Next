<script setup lang="ts" generic="T">
defineProps<{ items: T[] }>()
</script>

<template>
  <div data-testid="card-waterfall" class="columns-1 gap-3 sm:columns-2 lg:columns-3 xl:columns-4">
    <template v-for="(item, idx) in items" :key="(item as { id?: string }).id ?? idx">
      <slot :item="item" :index="idx" />
    </template>
  </div>
</template>
