<script setup lang="ts">
import { useI18n, useRoute } from '#imports'

const { t } = useI18n()
const route = useRoute()

const tabs = [
  { to: '/creator', icon: 'i-lucide-layout-dashboard', labelKey: 'creator.nav.items.home' },
  { to: '/creator/content', icon: 'i-lucide-files', labelKey: 'creator.nav.items.content' },
  { to: '/creator/topics', icon: 'i-lucide-message-square-text', labelKey: 'creator.nav.items.topics' },
  { to: '/creator/media', icon: 'i-lucide-folder-open', labelKey: 'creator.nav.items.media' },
  { to: '/creator/data', icon: 'i-lucide-chart-no-axes-column-increasing', labelKey: 'creator.nav.items.data' }
]
</script>

<template>
  <nav data-testid="creator-mobile-tabs" class="flex overflow-x-auto border-b border-slate-200 dark:border-slate-800 lg:hidden" :aria-label="t('creator.nav.mobileLabel')">
    <NuxtLink
      v-for="tab in tabs"
      :key="tab.to"
      :to="tab.to"
      class="flex h-11 shrink-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-xs font-semibold"
      :class="route.path === tab.to
        ? 'border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-primary)]'
        : 'border-transparent text-[var(--md-sys-color-on-surface-variant)]'"
    >
      <UIcon :name="tab.icon" class="size-4 shrink-0" />
      <span class="truncate">{{ t(tab.labelKey) }}</span>
    </NuxtLink>
  </nav>
</template>
