import { computed, ref, watch, type Ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import { ApiError } from '../../services/http'
import {
  createContentArticle,
  fetchEditableContentArticle,
  updateContentArticle,
  type ContentAuthoringOptions,
  type ContentWriteResponse
} from '../../features/content/api/content-authoring'
import {
  cloneContentDraft,
  serializeContentDraft,
  validateContentDraft,
  type ContentArticleWriteRequest,
  type ContentDraft,
  type ContentDraftValidationIssue,
  type ContentWriteStatus
} from '../../features/content/model/content-draft'

export interface UseContentEditorOptions extends ContentAuthoringOptions {
  initialDraft: ContentDraft
  createArticle?: typeof createContentArticle
  updateArticle?: typeof updateContentArticle
  fetchArticle?: typeof fetchEditableContentArticle
  uuidFactory?: () => string
}

export interface ContentEditorConflict {
  articleId: string
  localVersion: number
}

export class ContentDraftValidationError extends Error {
  readonly issues: ContentDraftValidationIssue[]

  constructor(issues: ContentDraftValidationIssue[]) {
    super('Content draft validation failed')
    this.name = 'ContentDraftValidationError'
    this.issues = issues
  }
}

function createUuid(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16)
    const value = character === 'x' ? random : (random & 0x3) | 0x8
    return value.toString(16)
  })
}

function snapshot(draft: ContentDraft): string {
  return JSON.stringify(draft)
}

export function useContentEditor(options: UseContentEditorOptions) {
  const config = useRuntimeConfig()
  const serviceOptions: ContentAuthoringOptions = {
    apiBase: options.apiBase ?? config.public.apiBase,
    ...(options.fetcher ? { fetcher: options.fetcher } : {})
  }
  const createArticle = options.createArticle ?? createContentArticle
  const updateArticle = options.updateArticle ?? updateContentArticle
  const fetchArticle = options.fetchArticle ?? fetchEditableContentArticle
  const uuidFactory = options.uuidFactory ?? createUuid

  const draft = ref<ContentDraft>(cloneContentDraft(options.initialDraft)) as Ref<ContentDraft>
  const baseline = ref(snapshot(draft.value))
  const saving = ref(false)
  const submitting = ref(false)
  const reloading = ref(false)
  const error = ref<unknown>(null)
  const validationIssues = ref<ContentDraftValidationIssue[]>([])
  const conflict = ref<ContentEditorConflict | null>(null)
  let createOperation: { signature: string; key: string } | null = null

  const dirty = computed(() => snapshot(draft.value) !== baseline.value)
  const busy = computed(() => saving.value || submitting.value || reloading.value)
  const version = computed(() => draft.value.version)

  watch(draft, () => {
    if (validationIssues.value.length) validationIssues.value = []
    if (error.value instanceof ContentDraftValidationError) error.value = null
  }, { deep: true })

  function markSaved(nextDraft = draft.value) {
    baseline.value = snapshot(nextDraft)
  }

  function replaceDraft(nextDraft: ContentDraft) {
    draft.value = cloneContentDraft(nextDraft)
    error.value = null
    validationIssues.value = []
    conflict.value = null
    createOperation = null
    markSaved(draft.value)
  }

  function validate(mode: 'draft' | 'submit') {
    const result = validateContentDraft(draft.value, mode)
    validationIssues.value = result.issues
    if (!result.valid) throw new ContentDraftValidationError(result.issues)
  }

  function createKeyFor(request: ContentArticleWriteRequest): string {
    const signature = JSON.stringify(request)
    if (createOperation?.signature === signature) return createOperation.key
    createOperation = { signature, key: uuidFactory() }
    return createOperation.key
  }

  async function persist(status: ContentWriteStatus): Promise<ContentWriteResponse> {
    const request = serializeContentDraft(draft.value, status)
    if (draft.value.id) {
      return updateArticle(draft.value.id, request, draft.value.version, serviceOptions)
    }
    return createArticle(request, createKeyFor(request), serviceOptions)
  }

  async function run(status: ContentWriteStatus): Promise<ContentWriteResponse> {
    const isSubmit = status === 'PUBLISHED'
    const state = isSubmit ? submitting : saving
    if (busy.value) throw new Error('Content editor is busy')

    error.value = null
    conflict.value = null
    try {
      validate(isSubmit ? 'submit' : 'draft')
    } catch (caught) {
      error.value = caught
      throw caught
    }

    state.value = true
    try {
      const response = await persist(status)
      draft.value.id = response.articleId
      draft.value.version = response.version
      draft.value.status = isSubmit ? 'IN_REVIEW' : 'DRAFT'
      markSaved()
      createOperation = null
      return response
    } catch (caught) {
      error.value = caught
      if (caught instanceof ApiError) caught.silent = true
      if (caught instanceof ApiError && caught.code === 409 && draft.value.id) {
        conflict.value = { articleId: draft.value.id, localVersion: draft.value.version }
      }
      throw caught
    } finally {
      state.value = false
    }
  }

  async function save() {
    return run('DRAFT')
  }

  async function submit() {
    return run('PUBLISHED')
  }

  async function reload() {
    if (!draft.value.id || reloading.value) return draft.value
    reloading.value = true
    error.value = null
    try {
      const latest = await fetchArticle(draft.value.id, serviceOptions)
      replaceDraft(latest)
      return latest
    } catch (caught) {
      error.value = caught
      if (caught instanceof ApiError) caught.silent = true
      throw caught
    } finally {
      reloading.value = false
    }
  }

  return {
    draft,
    dirty,
    saving,
    submitting,
    reloading,
    busy,
    error,
    version,
    conflict,
    validationIssues,
    save,
    submit,
    reload,
    replaceDraft
  }
}
