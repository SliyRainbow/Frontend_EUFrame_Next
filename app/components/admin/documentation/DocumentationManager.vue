<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import AdminListToolbar from '../AdminListToolbar.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import { useDocumentationManager } from '../../../composables/content/useDocumentationManager'

const { t } = useI18n()
const { keyword, selectedCategory, page, totalPages, categories, documents, loading, failed, showFilters, saving, categoryOpen, categoryId, categoryForm, load, search, editCategory, saveCategory, removeCategory, removeDocument } = useDocumentationManager()
const valueOf = (event: Event) => (event.target as HTMLInputElement).value
const categoryTabs = computed(() => [{ key: '', label: t('documentation.all') }, ...categories.value.map(category => ({ key: category.id, label: category.title }))])
</script>

<template>
  <div class="space-y-4" data-testid="documentation-manager" :aria-busy="loading">
    <header class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="text-2xl font-bold">{{ t('documentation.manage') }}</h1>
      <NuxtLink data-testid="document-new" to="/admin/content/documents/new" class="rounded-full bg-[var(--md-sys-color-primary)] px-5 py-2.5 text-[var(--md-sys-color-on-primary)]">{{ t('documentation.new') }}</NuxtLink>
    </header>
    <details class="rounded-2xl border border-[var(--md-sys-color-outline-variant)] px-4 py-3" data-testid="document-categories">
      <summary class="cursor-pointer text-sm font-semibold">{{ t('documentation.categories') }}</summary>
      <ul class="document-categories mt-3">
        <template v-if="loading && !categories.length">
          <li v-for="item in 4" :key="item" class="flex h-12 items-center rounded-xl bg-[var(--md-sys-color-surface-container)] px-3" aria-hidden="true"><div class="ef-shimmer h-4 w-24 rounded-full" /></li>
        </template>
        <template v-else><li v-for="category in categories" :key="category.id" class="flex min-w-0 items-center gap-1 rounded-xl bg-[var(--md-sys-color-surface-container)] py-1 pl-3 pr-1">
          <span class="min-w-0 flex-1 truncate text-sm font-medium" :title="category.title">{{ category.title }}</span>
          <md-icon-button :disabled.prop="saving" :aria-label="`${t('documentation.editCategory')}：${category.title}`" :title="t('documentation.editCategory')" @click="editCategory(category)"><UIcon name="i-lucide-pencil" class="size-5" /></md-icon-button>
          <md-icon-button :disabled.prop="saving" :aria-label="`${t('documentation.delete')}：${category.title}`" :title="t('documentation.delete')" @click="removeCategory(category)"><UIcon name="i-lucide-trash-2" class="size-5" /></md-icon-button>
        </li></template>
        <li class="flex items-center"><md-text-button data-testid="document-category-new" :disabled.prop="saving || loading" @click="editCategory()">{{ t('documentation.newCategory') }}</md-text-button></li>
      </ul>
    </details>
    <div v-if="loading && !categories.length" class="flex min-h-14 items-center gap-4 border-b border-[var(--md-sys-color-outline-variant)] pb-2 max-[700px]:flex-col-reverse max-[700px]:items-stretch" aria-hidden="true">
      <div class="flex min-w-0 flex-1 gap-4 py-3"><div v-for="item in 5" :key="item" class="ef-shimmer h-4 min-w-0 flex-1 rounded-full" /></div>
      <div class="ef-shimmer h-10 w-72 max-w-full rounded-full max-[700px]:w-full" />
    </div>
    <AdminListToolbar v-else-if="showFilters" v-model:active-key="selectedCategory" v-model:search-value="keyword" :tabs="categoryTabs" :tabs-label="t('documentation.categories')" :pending="loading" searchable :search-placeholder="t('documentation.search')" test-id="documentation-toolbar" @search="search()" @refresh="load()" />
    <div v-if="loading" data-testid="documentation-manager-skeleton" role="status" :aria-label="t('documentation.loading')">
      <ul class="divide-y divide-[var(--md-sys-color-outline-variant)]" aria-hidden="true">
        <li v-for="item in (documents.length || 8)" :key="item" class="flex items-center justify-between gap-4 py-3">
          <div class="min-w-0 flex-1 space-y-2 py-1"><div class="ef-shimmer h-4 w-2/5 rounded-full" /><div class="ef-shimmer h-3 w-24 rounded-full" /></div>
          <div class="ef-shimmer h-4 w-16 shrink-0 rounded-full" />
        </li>
      </ul>
    </div>
    <LoadErrorState v-else-if="failed" data-testid="documentation-load-error" :title="t('documentation.loadErrorTitle')" :message="t('documentation.loadErrorHint')" :retry-label="t('documentation.retry')" @retry="load()" />
    <p v-else-if="!documents.length">{{ t('documentation.empty') }}</p>
    <ul v-else class="divide-y divide-[var(--md-sys-color-outline-variant)]">
      <li v-for="document in documents" :key="document.id" class="flex flex-wrap items-center justify-between gap-3 py-3">
        <div class="min-w-0"><NuxtLink :to="`/admin/content/documents/${document.id}`" class="font-semibold hover:text-[var(--md-sys-color-primary)]">{{ document.title }}</NuxtLink><p class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ document.categoryTitle }} · {{ t(`documentation.statuses.${document.status}`) }}</p></div>
        <div class="flex items-center gap-4 text-sm"><NuxtLink :to="`/admin/content/documents/${document.id}`" class="text-[var(--md-sys-color-primary)]">{{ t('documentation.edit') }}</NuxtLink><md-text-button v-if="document.status !== 'PUBLISHED'" :disabled.prop="saving" @click="removeDocument(document)">{{ t('documentation.delete') }}</md-text-button></div>
      </li>
    </ul>
    <div v-if="!loading && totalPages > 1" class="flex items-center justify-between"><md-text-button :disabled.prop="page <= 1" @click="page--">{{ t('documentation.previous') }}</md-text-button><span>{{ page }} / {{ totalPages }}</span><md-text-button :disabled.prop="page >= totalPages" @click="page++">{{ t('documentation.next') }}</md-text-button></div>
    <ModalDialog :open="categoryOpen" :title="t(categoryId ? 'documentation.editCategory' : 'documentation.newCategory')" closable :close-label="t('documentation.cancel')" @close="categoryOpen = false">
      <form class="space-y-4" @submit.prevent="saveCategory()">
        <md-outlined-text-field data-testid="document-category-title" :value.prop="categoryForm.title" :disabled.prop="saving" :label="t('documentation.titleLabel')" maxlength="100" required class="w-full" @input="categoryForm.title = valueOf($event)" />
        <md-outlined-text-field data-testid="document-category-slug" :value.prop="categoryForm.slug" :disabled.prop="saving || Boolean(categoryId)" :label="t('documentation.slug')" maxlength="80" required pattern="[a-z0-9]+(-[a-z0-9]+)*" class="w-full" @input="categoryForm.slug = valueOf($event)" />
        <md-outlined-text-field :value.prop="categoryForm.description" :disabled.prop="saving" :label="t('documentation.description')" type="textarea" maxlength="300" class="w-full" @input="categoryForm.description = valueOf($event)" />
        <md-outlined-text-field :value.prop="String(categoryForm.position)" :disabled.prop="saving" :label="t('documentation.position')" type="number" min="0" required class="w-full" @input="categoryForm.position = Number(valueOf($event))" />
        <md-filled-button data-testid="document-category-save" type="submit" :disabled.prop="saving">{{ t('documentation.saveCategory') }}</md-filled-button>
      </form>
    </ModalDialog>
  </div>
</template>

<style scoped>
.document-categories {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  gap: 0.5rem;
}
</style>
