<script setup lang="ts">
/**
 * 标签合并为同义词对话框：检索并选定目标规范标签，确认后由父容器执行存量作品标签迁移与同义词绑定。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import AdminTagMergeModal from '../AdminTagMergeModal.vue'
import { fetchAdminContentTags } from '../../../features/content/api/tagAdmin'
import type { AdminContentTag, ContentTagRef } from '../../../features/content/model/tag'

const props = defineProps<{
  /** 要并掉的标签；null 时关闭 */
  source: AdminContentTag | null
  apiBase?: string
  merging: boolean
}>()

const emit = defineEmits<{
  close: []
  confirm: [canonical: ContentTagRef]
}>()

const { t } = useI18n()
const CANDIDATE_LIMIT = 8

const title = computed(() => props.source ? t('admin.contentTags.merge.title', { name: props.source.name }) : '')

async function searchCandidates(query: string, signal: AbortSignal): Promise<AdminContentTag[]> {
  const page = await fetchAdminContentTags(
    { keyword: query, page: 1, size: CANDIDATE_LIMIT + 1 },
    { apiBase: props.apiBase, signal }
  )
  return page.items
    .filter(tag => tag.canonical === null && tag.id !== props.source?.id)
    .slice(0, CANDIDATE_LIMIT)
}

function candidateSupportingText(tag: AdminContentTag): string {
  return t('admin.contentTags.usage', { count: tag.usageCount })
}

function consequenceText(selected: ContentTagRef): string {
  if (!props.source) return ''
  return t('admin.contentTags.merge.consequence', {
    alias: props.source.name,
    canonical: selected.name,
    count: props.source.usageCount
  })
}
</script>

<template>
  <AdminTagMergeModal
    :open="source !== null"
    :identity-key="source?.id ?? ''"
    :title="title"
    :hint="t('admin.contentTags.merge.hint')"
    :search-placeholder="t('admin.contentTags.merge.searchPlaceholder')"
    :no-candidates-text="t('admin.contentTags.merge.noCandidates')"
    :confirm-text="t('admin.contentTags.merge.confirm')"
    :merging="merging"
    test-id-prefix="admin-tag-merge"
    :search-candidates="searchCandidates"
    :consequence-text="consequenceText"
    :candidate-supporting-text="candidateSupportingText"
    @close="emit('close')"
    @confirm="emit('confirm', $event)"
  />
</template>
