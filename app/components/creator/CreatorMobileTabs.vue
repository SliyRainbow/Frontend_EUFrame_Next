<script setup lang="ts">
import { useI18n } from '#imports'

const { t } = useI18n()

const tabs = [
  { to: '/creator', icon: 'i-lucide-layout-dashboard', labelKey: 'creator.nav.items.home' },
  { to: '/creator/content', icon: 'i-lucide-files', labelKey: 'creator.nav.items.content' },
  { to: '/creator/topics', icon: 'i-lucide-message-square-text', labelKey: 'creator.nav.items.topics' },
  { to: '/creator/data', icon: 'i-lucide-chart-no-axes-column-increasing', labelKey: 'creator.nav.items.data' }
]
</script>

<template>
  <nav data-testid="creator-mobile-tabs" class="grid grid-cols-4 border-b border-slate-200 dark:border-slate-800 lg:hidden" :aria-label="t('creator.nav.mobileLabel')">
    <NuxtLink
      v-for="tab in tabs"
      :key="tab.to"
      :to="tab.to"
      class="flex h-11 min-w-0 items-center justify-center gap-1.5 border-b-2 border-transparent px-2 text-xs font-semibold text-slate-500"
      active-class="border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-300"
    >
      <UIcon :name="tab.icon" class="size-4 shrink-0" />
      <span class="truncate">{{ t(tab.labelKey) }}</span>
    </NuxtLink>
  </nav>
</template>
