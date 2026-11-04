<script setup lang="ts">
import { computed } from 'vue'
import { definePageMeta, useAsyncData, useI18n, useRequestFetch, useRoute, useRouter, useRuntimeConfig } from '#imports'
import ContentEditorShell from '../../../components/content/editor/ContentEditorShell.vue'
import { useSeo } from '../../../composables/ui/useSeo'
import { fetchEditableContentArticle } from '../../../features/content/api/content-authoring'
import { routeParamId } from '../../../utils/id'
import type { Fetcher } from '../../../services/http'

definePageMeta({ layout: 'default', layoutProps: { mode: 'creator' }, middleware: 'auth' })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const config = useRuntimeConfig()
const requestFetch = import.meta.server ? useRequestFetch() as Fetcher : undefined
const articleId = computed(() => routeParamId(route.params.id))
const { data: draft, pending, error, refresh } = await useAsyncData(
  () => `creator-edit:${articleId.value}`,
  () => fetchEditableContentArticle(articleId.value, { apiBase: config.public.apiBase, fetcher: requestFetch })
)

useSeo({
  title: () => draft.value?.title || t('creator.edit.seoTitle'),
  description: () => t('creator.edit.seoDescription'),
  robots: 'noindex,nofollow'
})
</script>

<template>
  <div data-testid="creator-edit-page" class="min-h-48">
    <div v-if="pending" data-testid="creator-edit-loading" class="mx-auto max-w-4xl space-y-4 py-6">
      <div class="h-14 w-64 animate-pulse rounded-lg bg-[var(--md-sys-color-surface-container-low)] motion-reduce:animate-none" />
      <div class="h-96 animate-pulse rounded-lg bg-[var(--md-sys-color-surface-container-low)] motion-reduce:animate-none" />
    </div>
    <section v-else-if="error || !draft" data-testid="creator-edit-error" class="mx-auto flex min-h-56 max-w-2xl flex-col items-center justify-center gap-3 rounded-lg bg-[var(--md-sys-color-error-container)] p-6 text-center text-[var(--md-sys-color-on-error-container)]">
      <UIcon name="i-lucide-file-warning" class="size-7" />
      <h1 class="text-lg font-semibold">{{ t('creator.edit.loadFailed') }}</h1>
      <div class="flex flex-wrap justify-center gap-2">
        <button type="button" class="h-10 rounded-full bg-[var(--md-sys-color-error)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-error)]" @click="() => refresh()">{{ t('creator.actions.retry') }}</button>
        <button type="button" class="h-10 rounded-full px-4 text-sm font-semibold" @click="router.push('/creator')">{{ t('creator.actions.back') }}</button>
      </div>
    </section>
    <ContentEditorShell v-else :key="`${draft.id}:${draft.version}`" :initial-draft="draft" />
  </div>
</template>
