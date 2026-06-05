<script setup lang="ts">
import { useI18n } from '#imports'

interface ExtraTab {
  key: string
  labelKey: string
}

const props = withDefaults(defineProps<{ extraTabs?: ExtraTab[] }>(), {
  extraTabs: () => []
})

const { t } = useI18n()
</script>

<template>
  <div data-testid="channel-tabs" class="relative mt-2 flex h-12 items-center justify-between">
    <div class="inline-flex items-center gap-2">
      <button
        data-testid="channel-tab-hot"
        type="button"
        class="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-bold text-blue-600 shadow-sm ring-1 ring-slate-100 dark:bg-slate-900 dark:ring-slate-800"
      >
        <UIcon name="i-lucide-flame" class="size-3.5 text-orange-500" />
        {{ t('pages.common.tabs.hot') }}
      </button>
      <button
        data-testid="channel-tab-latest"
        type="button"
        class="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-slate-500 hover:text-blue-500 dark:text-slate-300"
      >
        <UIcon name="i-lucide-clock-3" class="size-3.5" />
        {{ t('pages.common.tabs.latest') }}
      </button>
      <button
        v-for="tab in props.extraTabs"
        :key="tab.key"
        :data-testid="`channel-tab-${tab.key}`"
        type="button"
        class="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-slate-500 hover:text-blue-500 dark:text-slate-300"
      >
        {{ t(tab.labelKey) }}
      </button>
    </div>

    <button
      data-testid="channel-refresh"
      type="button"
      class="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-blue-500 dark:text-slate-300"
    >
      <UIcon name="i-lucide-refresh-cw" class="size-3.5" />
      {{ t('pages.common.refresh') }}
    </button>
  </div>
</template>
