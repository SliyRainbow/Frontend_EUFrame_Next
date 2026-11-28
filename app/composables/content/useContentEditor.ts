import { computed, ref, watch, type Ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import { ApiError } from '../../services/http'
import { createUuid } from '../../utils/uuid'
import {
  createContentArticle,
  discardContentRevision,
  fetchEditableContentArticle,
  updateContentArticle,
  type ContentAuthoringOptions,
  type ContentWriteResponse
} from '../../features/content/api/content-authoring'
import {
  carryOverLocalDraftState,
  cloneContentDraft,
  serializeContentDraft,
  snapshotContentDraft,
  validateContentDraft,
  type ContentArticleWriteRequest,
  type ContentDraft,
  type ContentDraftValidationContext,
  type ContentDraftValidationIssue,
  type ContentWriteStatus
} from '../../features/content/model/content-draft'

export interface UseContentEditorOptions extends ContentAuthoringOptions {
  initialDraft: ContentDraft
  /** 校验时需要的站点配置（如允许的网盘域名）；每次校验时现取，站点设置刷新后立即生效 */
  validationContext?: () => ContentDraftValidationContext
  createArticle?: typeof createContentArticle
  updateArticle?: typeof updateContentArticle
  fetchArticle?: typeof fetchEditableContentArticle
  discardRevision?: typeof discardContentRevision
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

export class ContentEditorRefreshError extends Error {
  readonly messageKey = 'creator.editor.savedNeedsReload'

  constructor(cause?: unknown) {
    super('Saved article must be reloaded before editing again', { cause })
    this.name = 'ContentEditorRefreshError'
  }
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
  const discardRevisionRequest = options.discardRevision ?? discardContentRevision
  const uuidFactory = options.uuidFactory ?? createUuid

  const draft = ref<ContentDraft>(cloneContentDraft(options.initialDraft)) as Ref<ContentDraft>
  const baseline = ref(snapshotContentDraft(draft.value))
  const saving = ref(false)
  const submitting = ref(false)
  const reloading = ref(false)
  const discarding = ref(false)
  const needsReload = ref(false)
  const error = ref<unknown>(null)
  const validationIssues = ref<ContentDraftValidationIssue[]>([])
  const conflict = ref<ContentEditorConflict | null>(null)
  let createOperation: { signature: string; key: string } | null = null

  const dirty = computed(() => snapshotContentDraft(draft.value) !== baseline.value)
  const busy = computed(() => saving.value || submitting.value || reloading.value || discarding.value)
  const version = computed(() => draft.value.version)

  watch(draft, () => {
    if (validationIssues.value.length) validationIssues.value = []
    if (error.value instanceof ContentDraftValidationError) error.value = null
  }, { deep: true })

  function markSaved(nextDraft = draft.value) {
    baseline.value = snapshotContentDraft(nextDraft)
  }

  function replaceDraft(nextDraft: ContentDraft) {
    draft.value = cloneContentDraft(nextDraft)
    error.value = null
    validationIssues.value = []
    conflict.value = null
    needsReload.value = false
    createOperation = null
    markSaved(draft.value)
  }

  function validate(mode: 'draft' | 'submit') {
    const result = validateContentDraft(draft.value, mode, options.validationContext?.() ?? {})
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
    if (needsReload.value) throw new ContentEditorRefreshError()

    error.value = null
    conflict.value = null
    try {
      validate(isSubmit ? 'submit' : 'draft')
    } catch (caught) {
      error.value = caught
      throw caught
    }

    state.value = true
    const submittedSnapshot = snapshotContentDraft(draft.value)
    try {
      const response = await persist(status)
      const changedDuringSave = snapshotContentDraft(draft.value) !== submittedSnapshot
      draft.value.id = response.articleId
      draft.value.version = response.version
      createOperation = null
      // Generated child IDs and review status belong to the server. Reusing an
      // ID-less draft would delete/recreate episodes, tracks and their relations.
      // 取回期间编辑器仍处于保存中（busy），不会有第二次写入；只有取回失败或保存期间本地又改过，
      // 才进入「需要重新载入」——正常保存不该闪出这条提示。
      const pendingSnapshot = snapshotContentDraft(draft.value)
      try {
        const latest = await fetchArticle(response.articleId, serviceOptions)
        if (changedDuringSave || snapshotContentDraft(draft.value) !== pendingSnapshot) throw new ContentEditorRefreshError()
        // 小说已打开的正文、章节的本地标识接回去：正在写的那一章不会因为保存而重新加载、丢掉光标
        replaceDraft(carryOverLocalDraftState(latest, draft.value))
      } catch (cause) {
        needsReload.value = true
        throw cause instanceof ContentEditorRefreshError ? cause : new ContentEditorRefreshError(cause)
      }
      return response
    } catch (caught) {
      error.value = caught
      if (caught instanceof ApiError) caught.silent = true
      if (caught instanceof ApiError && caught.status === 409 && draft.value.id) {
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

  /** 放弃修订稿：线上版本不变，编辑器回到线上版本 */
  async function discardRevision() {
    const articleId = draft.value.id
    if (!articleId || !draft.value.review.revision || busy.value) return
    discarding.value = true
    error.value = null
    conflict.value = null
    try {
      await discardRevisionRequest(articleId, draft.value.version, serviceOptions)
      replaceDraft(await fetchArticle(articleId, serviceOptions))
    } catch (caught) {
      error.value = caught
      if (caught instanceof ApiError) caught.silent = true
      if (caught instanceof ApiError && caught.status === 409) conflict.value = { articleId, localVersion: draft.value.version }
      throw caught
    } finally {
      discarding.value = false
    }
  }

  return {
    draft,
    dirty,
    saving,
    submitting,
    reloading,
    discarding,
    needsReload,
    busy,
    error,
    version,
    conflict,
    validationIssues,
    save,
    submit,
    reload,
    discardRevision,
    replaceDraft
  }
}
