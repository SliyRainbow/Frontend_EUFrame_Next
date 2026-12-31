<script setup lang="ts">
/**
 * 用户文档编辑器（`/admin/content/documents/[id]`）：
 * 统一采用后台标准 `PageHeader` 与 `.admin-surface-card` 色调表单容器。
 */
import { useI18n } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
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
  <div class="space-y-4 pb-8" data-testid="documentation-editor" :aria-busy="loading">
    <PageHeader
      icon="i-lucide-book-open-text"
      :title="t(id !== 'new' || savedId ? 'documentation.edit' : 'documentation.new')"
    >
      <template #actions>
        <NuxtLink v-if="savedId && form.status === 'PUBLISHED'" :to="`/docs/${form.slug}`" target="_blank" class="admin-action-link">
          {{ t('documentation.publicLink') }}
          <UIcon name="i-lucide-arrow-up-right" class="size-4" />
        </NuxtLink>
        <NuxtLink to="/admin/content/documents" class="admin-action-link">
          <UIcon name="i-lucide-arrow-left" class="size-4" />
          {{ t('documentation.cancel') }}
        </NuxtLink>
      </template>
    </PageHeader>

    <DocumentationEditorSkeleton v-if="loading" />
    <LoadErrorState
      v-else-if="failed"
      data-testid="documentation-load-error"
      :pending="loading"
      :title="t('documentation.loadErrorTitle')"
      :message="t('documentation.loadErrorHint')"
      :retry-label="t('documentation.retry')"
      @retry="load()"
    />
    <form v-else-if="ready" class="admin-surface-card space-y-5 p-5 sm:p-6" @submit.prevent="save()">
      <fieldset :disabled="saving" :inert="saving" class="space-y-5">
        <div class="grid gap-5 sm:grid-cols-2">
          <md-outlined-text-field :value.prop="form.title" :disabled.prop="saving" :label="t('documentation.titleLabel')" data-testid="document-title-input" required maxlength="200" class="w-full sm:col-span-2" @input="form.title = valueOf($event)" />
          <md-outlined-text-field :value.prop="form.slug" :disabled.prop="saving || Boolean(savedId)" :label="t('documentation.slug')" :supporting-text="t('documentation.slugHint')" data-testid="document-slug-input" required maxlength="120" pattern="[a-z0-9]+(-[a-z0-9]+)*" class="w-full" @input="form.slug = valueOf($event)" />
          <md-outlined-select :value.prop="form.categoryId" :disabled.prop="saving" :label="t('documentation.category')" data-testid="document-category-input" menu-positioning="fixed" required class="w-full" @change="form.categoryId = valueOf($event)">
            <md-select-option v-for="category in categories" :key="category.id" :value="category.id">
              <div slot="headline">
                {{ category.title }}
              </div>
            </md-select-option>
          </md-outlined-select>
          <md-outlined-select :value.prop="form.status" :disabled.prop="saving" :label="t('documentation.status')" data-testid="document-status-input" menu-positioning="fixed" class="w-full" @change="form.status = valueOf($event) as typeof form.status">
            <md-select-option v-for="status in (['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const)" :key="status" :value="status">
              <div slot="headline">
                {{ t(`documentation.statuses.${status}`) }}
              </div>
            </md-select-option>
          </md-outlined-select>
          <md-outlined-text-field :value.prop="String(form.position)" :disabled.prop="saving" :label="t('documentation.position')" type="number" min="0" required class="w-full" @input="form.position = Number(valueOf($event))" />
          <md-outlined-text-field :value.prop="form.summary" :disabled.prop="saving" :label="t('documentation.summary')" type="textarea" maxlength="500" rows="2" class="w-full sm:col-span-2" @input="form.summary = valueOf($event)" />
        </div>
        <div class="space-y-2">
          <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
            {{ t('documentation.body') }}
          </p>
          <ContentRichTextEditor v-model="form.bodyHtml" :disabled="saving" test-id="document-body" images="upload" />
        </div>
      </fieldset>
      <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
        <p v-if="form.status === 'PUBLISHED'" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('documentation.publishHint') }}
        </p>
        <div class="ml-auto flex flex-wrap items-center gap-3">
          <NuxtLink to="/admin/content/documents" class="admin-action-link">{{ t('documentation.cancel') }}</NuxtLink>
          <md-filled-button data-testid="document-save" type="submit" :disabled.prop="saving">
            {{ t(form.status === 'PUBLISHED' ? 'documentation.savePublished' : 'documentation.save') }}
          </md-filled-button>
        </div>
      </div>
    </form>
  </div>
</template>
