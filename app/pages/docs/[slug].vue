<script setup lang="ts">
import { computed } from 'vue'
import { createError, useAsyncData, useI18n, useRequestFetch, useRoute, useRuntimeConfig } from '#imports'
import { fetchDocument, fetchDocuments } from '../../features/content/api/documentation'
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
  try {
    const options = { apiBase, fetcher, signal: context.signal }
    const document = await fetchDocument(slug.value, options)
    const related = await fetchDocuments({ categoryId: document.categoryId, size: 100 }, options)
    return { document, related: related.content }
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) throw createError({ statusCode: 404, message: t('documentation.empty') })
    throw error
  }
}, { lazy: true })
const loading = computed(() => status.value === 'pending' || (status.value === 'idle' && !data.value))
if (error.value?.statusCode === 404) throw createError({ statusCode: 404, message: t('documentation.empty') })
useSeo({ title: () => data.value?.document.title ?? t('documentation.title'), description: () => data.value?.document.summary ?? '', ogType: 'article' })
</script>

<template>
  <DocumentationReaderSkeleton v-if="loading" />
  <LoadErrorState v-else-if="error" data-testid="documentation-load-error" :title="t(error.statusCode === 404 ? 'documentation.empty' : 'documentation.loadErrorTitle')" :message="t(error.statusCode === 404 ? 'documentation.notFoundHint' : 'documentation.loadErrorHint')" :icon="error.statusCode === 404 ? 'i-mdi-file-document-outline' : 'i-mdi-cloud-off-outline'" :retry-label="t('documentation.retry')" @retry="refresh()" />
  <DocumentationReader v-else-if="data" :document="data.document" :related="data.related" />
</template>
