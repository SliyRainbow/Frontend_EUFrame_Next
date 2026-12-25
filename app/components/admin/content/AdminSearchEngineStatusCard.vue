<script setup lang="ts">
/**
 * 全文检索与同义词引擎状态栏：展示当前生效的检索引擎（Meilisearch 或关系型自动兜底）、
 * 生效同义词组规模及索引文档量，支持编辑或管理员一键同步同义词词典与重建索引。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { ContentSearchEngineStatus } from '../../../features/content/model/tag'

const props = defineProps<{
  status: ContentSearchEngineStatus | null
  syncing: boolean
}>()

const emit = defineEmits<{
  sync: [fullRebuild: boolean]
}>()

const { t, locale } = useI18n()
const numberFormat = computed(() => new Intl.NumberFormat(locale.value))
const isMeiliActive = computed(() => props.status?.activeEngine === 'MEILISEARCH')
</script>

<template>
  <section
    v-if="status"
    data-testid="admin-search-engine-status"
    class="admin-surface-card flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
  >
    <div class="min-w-0 space-y-1">
      <div class="flex flex-wrap items-center gap-2">
        <UIcon
          :name="isMeiliActive ? 'i-lucide-zap' : 'i-lucide-database'"
          class="size-4 shrink-0 text-[var(--md-sys-color-primary)]"
        />
        <span class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          {{ t('admin.contentTags.searchEngine.title') }}
        </span>
        <span
          data-testid="admin-search-engine-mode"
          class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium"
          :class="isMeiliActive
            ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
            : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'"
        >
          {{ isMeiliActive ? t('admin.contentTags.searchEngine.meiliActive') : t('admin.contentTags.searchEngine.postgresFallback') }}
        </span>
      </div>
      <div class="flex flex-wrap items-center gap-3 text-xs text-[var(--md-sys-color-on-surface-variant)]">
        <span data-testid="admin-search-synonym-groups">
          {{ t('admin.contentTags.searchEngine.synonymGroups', { count: numberFormat.format(status.activeSynonymGroups) }) }}
        </span>
        <span v-if="status.meilisearchConfigured">
          · {{ t('admin.contentTags.searchEngine.indexedDocs', { count: numberFormat.format(status.indexedDocuments) }) }}
        </span>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      <md-text-button
        data-testid="admin-search-sync-delta"
        :disabled="syncing || undefined"
        @click="emit('sync', false)"
      >
        {{ t('admin.contentTags.searchEngine.syncNow') }}
      </md-text-button>
      <md-text-button
        v-if="status.meilisearchConfigured"
        data-testid="admin-search-sync-full"
        :disabled="syncing || undefined"
        @click="emit('sync', true)"
      >
        {{ t('admin.contentTags.searchEngine.fullReindex') }}
      </md-text-button>
    </div>
  </section>
</template>
