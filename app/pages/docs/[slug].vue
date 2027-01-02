<script setup lang="ts">
import { computed, watch } from 'vue'
import { createError, navigateTo, useAsyncData, useI18n, useRequestFetch, useRoute, useRuntimeConfig } from '#imports'
import { fetchDocument, fetchDocuments, resolveDocumentRoute } from '../../features/content/api/documentation'
import type { DocumentSummary } from '../../features/content/model/documentation'
import { ApiError, type Fetcher } from '../../services/http'
import DocumentationReader from '../../components/documentation/DocumentationReader.vue'
import DocumentationReaderSkeleton from '../../components/documentation/DocumentationReaderSkeleton.vue'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { useSeo } from '../../composables/ui/useSeo'

const { t } = useI18n()
const route = useRoute()
const slug = computed(() => String(route.params.slug ?? ''))
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const fetcher = import.meta.server ? useRequestFetch() as Fetcher : undefined
const { data, status, error, refresh } = await useAsyncData(() => `document:${slug.value}`, async (_app, context) => {
  const options = { apiBase, fetcher, signal: context.signal }
  try {
    const document = await fetchDocument(slug.value, options)
    return { redirectPath: null as string | null, document }
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      const aliasTarget = await resolveDocumentRoute(`/docs/${slug.value}`, options).catch(() => null)
      if (aliasTarget && aliasTarget.startsWith('/docs/') && aliasTarget !== `/docs/${slug.value}`) {
        return { redirectPath: aliasTarget, document: null }
      }
      throw createError({ statusCode: 404, message: t('documentation.empty') })
    }
    throw error
  }
}, { lazy: true })
if (data.value?.redirectPath) {
  await navigateTo(data.value.redirectPath, { redirectCode: 301, replace: true })
}
watch(() => data.value?.redirectPath, (target) => {
  if (target) void navigateTo(target, { redirectCode: 301, replace: true })
})
const loading = computed(() => status.value === 'pending' || (status.value === 'idle' && !data.value) || Boolean(data.value?.redirectPath))
if (error.value?.statusCode === 404) throw createError({ statusCode: 404, message: t('documentation.empty') })
const { data: relatedData } = useAsyncData(
  () => `document-related:${data.value?.document?.categoryId ?? ''}`,
  async (_app, context) => {
    const categoryId = data.value?.document?.categoryId
    if (!categoryId) return []
    return fetchDocuments({ categoryId, size: 100 }, { apiBase, fetcher, signal: context.signal })
      .then(page => page.content)
      .catch(() => [])
  },
  {
    lazy: true,
    default: () => [] as DocumentSummary[],
    watch: [() => data.value?.document?.categoryId]
  }
)
const related = computed(() => {
  const categoryId = data.value?.document?.categoryId
  if (!categoryId) return []
  return (relatedData.value ?? []).filter(item => item.categoryId === categoryId)
})
useSeo({ title: () => data.value?.document?.title ?? t('documentation.title'), description: () => data.value?.document?.summary ?? '', ogType: 'article' })
</script>

<template>
  <DocumentationReaderSkeleton v-if="loading" />
  <LoadErrorState v-else-if="error" data-testid="documentation-load-error" :pending="loading" :title="t(error.statusCode === 404 ? 'documentation.empty' : 'documentation.loadErrorTitle')" :message="t(error.statusCode === 404 ? 'documentation.notFoundHint' : 'documentation.loadErrorHint')" :icon="error.statusCode === 404 ? 'i-mdi-file-document-outline' : 'i-mdi-cloud-off-outline'" :retry-label="t('documentation.retry')" @retry="refresh()" />
  <DocumentationReader v-else-if="data?.document" :document="data.document" :related="related" />
</template>
