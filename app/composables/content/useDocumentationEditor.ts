import { computed, onMounted, reactive, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { onBeforeRouteLeave, useI18n, useRuntimeConfig } from '#imports'
import { fetchDocumentCategories, fetchDocumentForEdit, saveDocument } from '../../features/content/api/documentation'
import type { DocumentCategory, DocumentDetail, DocumentWrite } from '../../features/content/model/documentation'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { useFeedback } from '../ui/useFeedback'

const blank = (): DocumentWrite => ({ categoryId: '', title: '', slug: '', summary: '', bodyHtml: '', status: 'DRAFT', position: 0, version: 0 })

/** Owns one staff editing session; stale reads and saves cannot replace another document. */
export function useDocumentationEditor(id: MaybeRefOrGetter<string>) {
  const { t } = useI18n()
  const feedback = useFeedback()
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { sessionKey, isBackoffice } = useAuthSession()
  const scope = useRequestScope(() => `${sessionKey.value}:${toValue(id)}`)
  const form = reactive(blank())
  const categories = ref<DocumentCategory[]>([])
  const savedId = ref<string | null>(null)
  const baseline = ref<DocumentWrite | null>(null)
  const loading = ref(true)
  let mounted = false
  const saving = ref(false)
  const ready = ref(false)
  const failed = ref(false)
  const dirty = computed(() => {
    const snapshot = baseline.value
    if (!ready.value || !snapshot) return false
    return form.categoryId !== snapshot.categoryId
      || form.title !== snapshot.title
      || form.slug !== snapshot.slug
      || form.summary !== snapshot.summary
      || form.status !== snapshot.status
      || form.position !== snapshot.position
      || form.version !== snapshot.version
      || form.bodyHtml !== snapshot.bodyHtml
  })
  function assign(document: DocumentDetail) {
    Object.assign(form, { categoryId: document.categoryId, title: document.title, slug: document.slug, summary: document.summary,
      bodyHtml: document.bodyHtml, status: document.status, position: document.position, version: document.version })
    savedId.value = document.id
    baseline.value = { ...form }
  }
  async function load() {
    Object.assign(form, blank())
    categories.value = []; savedId.value = null; baseline.value = null; ready.value = false; failed.value = false; saving.value = false
    loading.value = !mounted || isBackoffice.value
    if (!mounted || !isBackoffice.value) return
    const request = scope.begin(true)
    loading.value = true
    try {
      const options = { apiBase, signal: request.signal }
      const [catalog, document] = await Promise.all([fetchDocumentCategories(options), toValue(id) === 'new' ? null : fetchDocumentForEdit(toValue(id), options)])
      if (!request.current()) return
      categories.value = catalog
      if (document) assign(document)
      else { form.categoryId = catalog[0]?.id ?? ''; baseline.value = { ...form } }
      ready.value = true
    } catch (error) {
      if (request.current()) { failed.value = true; feedback.error(error instanceof Error ? error : t('documentation.requestFailed')) }
    } finally { if (request.current()) loading.value = false; request.finish() }
  }
  async function save() {
    if (!ready.value || saving.value || !isBackoffice.value) return
    if (!form.categoryId) { feedback.error(t('documentation.categoryRequired')); return }
    const request = scope.begin()
    saving.value = true
    try {
      const document = await saveDocument(savedId.value, { ...form }, { apiBase, signal: request.signal })
      if (!request.current()) return
      assign(document)
      feedback.success(t('documentation.saved'))
    } catch (error) { if (request.current()) feedback.error(error instanceof Error ? error : t('documentation.requestFailed')) } finally { if (request.current()) saving.value = false; request.finish() }
  }
  watch(() => `${sessionKey.value}:${toValue(id)}`, load, { immediate: true })
  onMounted(() => { mounted = true; void load() })
  onBeforeRouteLeave(() => !dirty.value || window.confirm(t('documentation.unsaved')))
  return { form, categories, savedId, loading, saving, ready, failed, dirty, load, save }
}
