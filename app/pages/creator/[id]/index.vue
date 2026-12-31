<script setup lang="ts">
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
import { computed } from 'vue'
import { definePageMeta, useAsyncData, useI18n, useRequestFetch, useRoute, useRouter, useRuntimeConfig } from '#imports'
import ContentEditorShell from '../../../components/content/editor/ContentEditorShell.vue'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useSeo } from '../../../composables/ui/useSeo'
import { fetchEditableContentArticle } from '../../../features/content/api/authoring'
import { routeParamId } from '../../../utils/id'
import type { Fetcher } from '../../../services/http'

definePageMeta({ layout: 'default', layoutProps: { mode: 'creator' }, middleware: 'auth' })

const { t } = useI18n()
const { sessionKey } = useAuthSession()
const route = useRoute()
const router = useRouter()
const config = useRuntimeConfig()
const requestFetch = import.meta.server ? useRequestFetch() as Fetcher : undefined
const articleId = computed(() => routeParamId(route.params.id))
const { data: draft, pending, error, refresh } = await useAsyncData(
  () => `creator-edit:${sessionKey.value}:${articleId.value}`,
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
    <LoadErrorState v-else-if="error || !draft" data-testid="creator-edit-error" :message="t('creator.edit.loadFailed')" :pending="pending" @retry="refresh()">
      <template #actions>
        <md-text-button @click="router.push('/creator')">
          {{ t('creator.actions.back') }}
        </md-text-button>
      </template>
    </LoadErrorState>
    <ContentEditorShell v-else :key="`${draft.id}:${draft.version}`" :initial-draft="draft" />
  </div>
</template>
