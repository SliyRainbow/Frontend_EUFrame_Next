<script setup lang="ts">
import { useI18n } from '#imports'
import ContentRichTextEditor from '../../content/editor/ContentRichTextEditor.vue'
import DocumentationEditorSkeleton from './DocumentationEditorSkeleton.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import { useDocumentationEditor } from '../../../composables/content/useDocumentationEditor'

const props = defineProps<{ id: string }>()
const { t } = useI18n()
const { form, categories, savedId, loading, saving, ready, failed, load, save } = useDocumentationEditor(() => props.id)
const valueOf = (event: Event) => (event.target as HTMLInputElement).value
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6" data-testid="documentation-editor" :aria-busy="loading">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-bold">{{ t(id !== 'new' || savedId ? 'documentation.edit' : 'documentation.new') }}</h1>
      <NuxtLink to="/admin/content/documents" class="admin-action-link">{{ t('documentation.cancel') }}</NuxtLink>
    </header>
    <DocumentationEditorSkeleton v-if="loading" />
    <LoadErrorState v-else-if="failed" data-testid="documentation-load-error" :title="t('documentation.loadErrorTitle')" :message="t('documentation.loadErrorHint')" :retry-label="t('documentation.retry')" @retry="load()" />
    <form v-else-if="ready" class="space-y-5" @submit.prevent="save()">
      <fieldset :disabled="saving" :inert="saving" class="space-y-5">
        <div class="grid gap-5 sm:grid-cols-2">
          <md-outlined-text-field :value.prop="form.title" :disabled.prop="saving" :label="t('documentation.titleLabel')" data-testid="document-title-input" required maxlength="200" class="w-full sm:col-span-2" @input="form.title = valueOf($event)" />
          <md-outlined-text-field :value.prop="form.slug" :disabled.prop="saving || Boolean(savedId)" :label="t('documentation.slug')" :supporting-text="t('documentation.slugHint')" data-testid="document-slug-input" required maxlength="120" pattern="[a-z0-9]+(-[a-z0-9]+)*" class="w-full" @input="form.slug = valueOf($event)" />
          <md-outlined-select :value.prop="form.categoryId" :disabled.prop="saving" :label="t('documentation.category')" data-testid="document-category-input" required class="w-full" @change="form.categoryId = valueOf($event)">
            <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- Material Web requires native named slots. -->
            <md-select-option v-for="category in categories" :key="category.id" :value="category.id"><div slot="headline">{{ category.title }}</div></md-select-option>
          </md-outlined-select>
          <md-outlined-select :value.prop="form.status" :disabled.prop="saving" :label="t('documentation.status')" data-testid="document-status-input" class="w-full" @change="form.status = valueOf($event) as typeof form.status">
            <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- Material Web requires native named slots. -->
            <md-select-option v-for="status in (['DRAFT','PUBLISHED','ARCHIVED'] as const)" :key="status" :value="status"><div slot="headline">{{ t(`documentation.statuses.${status}`) }}</div></md-select-option>
          </md-outlined-select>
          <md-outlined-text-field :value.prop="String(form.position)" :disabled.prop="saving" :label="t('documentation.position')" type="number" min="0" required class="w-full" @input="form.position = Number(valueOf($event))" />
          <md-outlined-text-field :value.prop="form.summary" :disabled.prop="saving" :label="t('documentation.summary')" type="textarea" maxlength="500" rows="2" class="w-full sm:col-span-2" @input="form.summary = valueOf($event)" />
        </div>
        <div class="space-y-2"><p class="text-sm font-medium">{{ t('documentation.body') }}</p><ContentRichTextEditor v-model="form.bodyHtml" :disabled="saving" test-id="document-body" images="upload" /></div>
      </fieldset>
      <p v-if="form.status === 'PUBLISHED'" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('documentation.publishHint') }}</p>
      <div class="flex flex-wrap items-center gap-4">
        <md-filled-button data-testid="document-save" type="submit" :disabled.prop="saving">{{ t(form.status === 'PUBLISHED' ? 'documentation.savePublished' : 'documentation.save') }}</md-filled-button>
        <NuxtLink v-if="savedId && form.status === 'PUBLISHED'" :to="`/docs/${form.slug}`" target="_blank" class="admin-action-link">
          {{ t('documentation.publicLink') }}
          <UIcon name="i-lucide-arrow-up-right" class="size-4" />
        </NuxtLink>
      </div>
    </form>
  </div>
</template>
