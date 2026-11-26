import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { deleteDocument, deleteDocumentCategory, fetchDocumentCategories, fetchDocuments, saveDocumentCategory } from '../../features/content/api/documentation'
import type { DocumentCategory, DocumentCategoryWrite, DocumentSummary } from '../../features/content/model/documentation'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { useFeedback } from '../ui/useFeedback'

/** Coordinates the staff document catalog and category mutations within one session. */
export function useDocumentationManager() {
  const { t } = useI18n()
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const feedback = useFeedback()
  const { sessionKey, isBackoffice } = useAuthSession()
  const keyword = ref(''), selectedCategory = ref(''), page = ref(1), totalPages = ref(0), totalElements = ref(0)
  const categories = ref<DocumentCategory[]>([]), documents = ref<DocumentSummary[]>([])
  const loading = ref(true), failed = ref(false), saving = ref(false), categoryOpen = ref(false)
  const showFilters = ref(false)
  const pendingDelete = ref<{ kind: 'category'; item: DocumentCategory } | { kind: 'document'; item: DocumentSummary } | null>(null)
  let mounted = false
  const categoryId = ref<string | null>(null)
  const categoryForm = reactive<DocumentCategoryWrite>({ slug: '', title: '', description: '', position: 0, version: 0 })
  const identity = computed(() => `${sessionKey.value}:${page.value}:${keyword.value}:${selectedCategory.value}`)
  const reads = useRequestScope(identity), writes = useRequestScope(sessionKey)
  watch(sessionKey, () => { documents.value = []; categories.value = []; totalElements.value = 0; categoryOpen.value = false; pendingDelete.value = null; saving.value = false; showFilters.value = false }, { flush: 'sync' })
  async function load() {
    if (!mounted || !isBackoffice.value) return
    const request = reads.begin(true)
    loading.value = true; failed.value = false
    try {
      const options = { apiBase, signal: request.signal }
      const [catalog, result] = await Promise.all([fetchDocumentCategories(options), fetchDocuments({ keyword: keyword.value, categoryId: selectedCategory.value || undefined, page: page.value, size: 20 }, options, true)])
      if (!request.current()) return
      categories.value = catalog; documents.value = result.content; totalPages.value = result.totalPages; totalElements.value = result.totalElements
      // Keep navigation for empty filtered results, but hide it until a catalog is available.
      showFilters.value = result.totalElements > 0 || Boolean(keyword.value.trim() || selectedCategory.value)
    } catch (error) { if (request.current()) { failed.value = true; feedback.error(error instanceof Error ? error : t('documentation.requestFailed')) } }
    finally { if (request.current()) loading.value = false; request.finish() }
  }
  function editCategory(category?: DocumentCategory) {
    if (saving.value) return
    categoryId.value = category?.id ?? null
    Object.assign(categoryForm, category ? { slug: category.slug, title: category.title, description: category.description, position: category.position, version: category.version } : { slug: '', title: '', description: '', position: categories.value.length, version: 0 })
    categoryOpen.value = true
  }
  async function mutate(task: (signal: AbortSignal) => Promise<unknown>, category = false, onSuccess?: () => void) {
    if (saving.value || !isBackoffice.value) return
    const request = writes.begin()
    saving.value = true
    try {
      await task(request.signal)
      if (!request.current()) return
      if (category) categoryOpen.value = false
      onSuccess?.()
      await load()
    } catch (error) { if (request.current()) feedback.error(error instanceof Error ? error : t('documentation.requestFailed')) }
    finally { if (request.current()) saving.value = false; request.finish() }
  }
  const saveCategory = () => mutate(signal => saveDocumentCategory(categoryId.value, { ...categoryForm }, { apiBase, signal }), true)
  function removeCategory(category: DocumentCategory) {
    if (saving.value) return
    pendingDelete.value = { kind: 'category', item: category }
  }
  function removeDocument(document: DocumentSummary) {
    if (saving.value) return
    pendingDelete.value = { kind: 'document', item: document }
  }
  function cancelDelete() {
    if (!saving.value) pendingDelete.value = null
  }
  function confirmDelete() {
    const target = pendingDelete.value
    if (!target) return
    return mutate(
      signal => target.kind === 'category'
        ? deleteDocumentCategory(target.item.id, target.item.version, { apiBase, signal })
        : deleteDocument(target.item.id, target.item.version, { apiBase, signal }),
      false,
      () => { pendingDelete.value = null }
    )
  }
  watch([sessionKey, page], load, { immediate: true })
  onMounted(() => { mounted = true; void load() })
  watch(selectedCategory, () => { if (page.value === 1) void load(); else page.value = 1 })
  function search() { if (page.value === 1) void load(); else page.value = 1 }
  return { keyword, selectedCategory, page, totalPages, totalElements, categories, documents, loading, failed, showFilters, saving, categoryOpen, categoryId, categoryForm, pendingDelete, load, search, editCategory, saveCategory, removeCategory, removeDocument, cancelDelete, confirmDelete }
}
