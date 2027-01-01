<script setup lang="ts">
/**
 * 社区论坛 · 话题与标签合并对话框：
 * 仅在同类型词条（`#话题` 并入 `#话题`、`帖子标签` 并入 `帖子标签`）内检索目标，
 * 确认后由服务端原子迁移关联帖子并移除原词条。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import AdminTagMergeModal, { type AdminTagMergeCandidate } from '../AdminTagMergeModal.vue'
import { fetchAdminForumTags, type AdminForumTagItem } from '../../../features/forum/api/admin'

const props = defineProps<{
  source: AdminForumTagItem | null
  apiBase?: string
  merging: boolean
}>()

const emit = defineEmits<{
  close: []
  confirm: [target: { id: string, name: string }]
}>()

const { t } = useI18n()
const CANDIDATE_LIMIT = 8

const identityKey = computed(() => props.source ? `${props.source.kind}:${props.source.id}` : '')

const title = computed(() => {
  if (!props.source) return ''
  return t(
    props.source.kind === 'TOPIC'
      ? 'admin.forum.tags.merge.topicTitle'
      : 'admin.forum.tags.merge.tagTitle',
    { name: props.source.name }
  )
})

function normalizeQuery(value: string): string {
  return value.trim().replace(/^#+/, '').trim()
}

async function searchCandidates(query: string, signal: AbortSignal): Promise<AdminForumTagItem[]> {
  if (!props.source) return []
  const page = await fetchAdminForumTags(
    { filter: props.source.kind, keyword: query, page: 1, size: CANDIDATE_LIMIT + 1 },
    { apiBase: props.apiBase, signal }
  )
  return page.items
    .filter(item => item.id !== props.source?.id)
    .slice(0, CANDIDATE_LIMIT)
}

function candidateHeadline(item: AdminForumTagItem): string {
  return `#${item.name}`
}

function candidateSupportingText(item: AdminForumTagItem): string {
  return t('admin.forum.tags.merge.usage', { total: item.usageCount, published: item.publishedCount })
}

function consequenceText(selected: AdminTagMergeCandidate): string {
  if (!props.source) return ''
  return t('admin.forum.tags.merge.consequence', {
    source: props.source.name,
    target: selected.name,
    count: props.source.usageCount
  })
}
</script>

<template>
  <AdminTagMergeModal
    :open="source !== null"
    :identity-key="identityKey"
    :title="title"
    :hint="t('admin.forum.tags.merge.hint')"
    :search-placeholder="t('admin.forum.tags.merge.searchPlaceholder')"
    :no-candidates-text="t('admin.forum.tags.merge.noCandidates')"
    :confirm-text="t('admin.forum.tags.merge.confirm')"
    :merging="merging"
    test-id-prefix="admin-forum-tag-merge"
    :normalize-query="normalizeQuery"
    :search-candidates="searchCandidates"
    :consequence-text="consequenceText"
    :candidate-headline="candidateHeadline"
    :candidate-supporting-text="candidateSupportingText"
    @close="emit('close')"
    @confirm="emit('confirm', $event)"
  />
</template>
