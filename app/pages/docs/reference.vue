<script setup lang="ts">
import { computed } from 'vue'
import { useAsyncData, useI18n, useRequestFetch, useRuntimeConfig } from '#imports'
import OpenApiReferenceExplorer from '../../components/documentation/OpenApiReferenceExplorer.vue'
import OpenApiReferenceSkeleton from '../../components/documentation/OpenApiReferenceSkeleton.vue'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { useSeo } from '../../composables/ui/useSeo'
import { fetchDocumentCategories, fetchDocuments } from '../../features/content/api/documentation'
import { fetchOpenApiSpecification, type RawJsonFetcher } from '../../features/content/api/openApiSpecification'
import { buildOpenApiReferenceCatalog } from '../../features/content/presentation/openApiReference'
import type { Fetcher } from '../../services/http'

const { t, locale } = useI18n()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const fetcher = import.meta.server ? useRequestFetch() as Fetcher : undefined
const rawFetcher = import.meta.server ? useRequestFetch() as RawJsonFetcher : undefined

const { data, status, error, refresh } = await useAsyncData('documentation:openapi-reference', async (_app, context) => {
  const docOptions = { apiBase, fetcher, signal: context.signal }
  const [rawSpec, categories] = await Promise.all([
    fetchOpenApiSpecification({ apiBase, fetcher: rawFetcher, signal: context.signal }),
    fetchDocumentCategories(docOptions).catch(() => [])
  ])
  const developerCategory = categories.find(item => item.slug === 'developers')
  const guidesPage = developerCategory
    ? await fetchDocuments({ categoryId: developerCategory.id, size: 50 }, docOptions).catch(() => null)
    : null
  return {
    rawSpec,
    guides: guidesPage?.content ?? []
  }
}, { lazy: true })

const catalog = computed(() => data.value ? buildOpenApiReferenceCatalog(data.value.rawSpec, locale.value) : null)
const loading = computed(() => status.value === 'pending' || (status.value === 'idle' && !data.value))

useSeo({
  title: () => t('documentation.apiReference.title'),
  description: () => t('documentation.apiReference.entrySummary')
})
</script>

<template>
  <OpenApiReferenceSkeleton v-if="loading" />
  <LoadErrorState
    v-else-if="error"
    data-testid="openapi-reference-load-error"
    :pending="loading"
    :title="t('documentation.apiReference.loadErrorTitle')"
    :message="t('documentation.apiReference.loadErrorHint')"
    icon="i-mdi-cloud-off-outline"
    :retry-label="t('documentation.retry')"
    @retry="refresh()"
  />
  <OpenApiReferenceExplorer
    v-else-if="data && catalog"
    :catalog="catalog"
    :guides="data.guides"
  />
</template>
