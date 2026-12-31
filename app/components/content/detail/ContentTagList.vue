<script setup lang="ts">
/** 详情页正文区块末尾的标签，五类详情页同一种样式；外边距由所在区块给 */
import { useI18n } from '#imports'

defineProps<{ tags: string[] }>()
const { t } = useI18n()
</script>

<template>
  <ul class="flex flex-wrap gap-2">
    <li v-for="tag in tags" :key="tag" class="min-w-0 max-w-full">
      <NuxtLink :to="{ path: '/search', query: { tag } }" :aria-label="t('contentMeta.browseTag', { tag })" class="inline-flex max-w-full items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container)] px-3 py-1 text-sm text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-secondary-container)] focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]">
        <span aria-hidden="true">#</span><span class="truncate">{{ tag }}</span>
      </NuxtLink>
    </li>
  </ul>
</template>
