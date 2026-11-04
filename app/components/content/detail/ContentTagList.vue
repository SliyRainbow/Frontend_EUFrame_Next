<script setup lang="ts">
/** 详情页正文区块末尾的标签，五类详情页同一种样式；外边距由所在区块给 */
defineProps<{ tags: string[] }>()
</script>

<template>
  <ul class="flex flex-wrap gap-2">
    <li v-for="tag in tags" :key="tag" class="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-300">
      {{ tag }}
    </li>
  </ul>
</template>
