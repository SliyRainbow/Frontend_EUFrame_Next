import { computed, nextTick, ref, shallowRef, watch, type Ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useDebouncedTimer } from '../ui/useDebouncedTimer'
import { ApiError } from '../../services/http'
import { createUuid } from '../../utils/uuid'
import {
  createContentArticle,
  discardContentRevision,
  fetchEditableContentArticle,
  updateContentArticle,
  type ContentAuthoringOptions,
  type ContentWriteResponse
} from '../../features/content/api/authoring'
import {
  carryOverLocalDraftState,
  cloneContentDraft,
  isContentDraftDirty,
  isContentDraftType,
  serializeContentDraft,
  validateContentDraft,
  type ContentArticleWriteRequest,
  type ContentDraft,
  type ContentDraftValidationContext,
  type ContentDraftValidationIssue,
  type ContentWriteStatus
} from '../../features/content/model/draft'

export type ContentEditorAutosaveState = 'idle' | 'saving' | 'saved' | 'error'

export interface ContentDraftBackup {
  draft: ContentDraft
  savedAt: string
  baseVersion: number
}

export interface UseContentEditorOptions extends ContentAuthoringOptions {
  initialDraft: ContentDraft
  /** 校验时需要的站点配置（如允许的网盘域名）；每次校验时现取，站点设置刷新后立即生效 */
  validationContext?: () => ContentDraftValidationContext
  /** 是否启用防抖自动保存草稿，默认 true */
  autosave?: boolean
  /** 后台自动保存草稿的防抖间隔（毫秒），默认 3000 */
  autosaveDelayMs?: number
  /** 本地 localStorage 备份防抖间隔（毫秒），默认 500 */
  localBackupDelayMs?: number
  /** 脏状态比对的防抖间隔（毫秒），默认 250 */
  dirtyCheckDelayMs?: number
  /** 本地草稿存储的用户隔离作用域，默认取当前登录用户 ID */
  storageScope?: string
  /** 外部条件允许自动保存时返回 true（例如无未完成的内联上传） */
  canAutosave?: () => boolean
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

const DRAFT_BACKUP_PREFIX = 'euframe:creator-draft:v1'
const DEFAULT_AUTOSAVE_DELAY_MS = 3000
const DEFAULT_LOCAL_BACKUP_DELAY_MS = 500
const DEFAULT_DIRTY_CHECK_DELAY_MS = 250

function buildDraftBackupKey(scope: string, draft: Pick<ContentDraft, 'id' | 'type'>): string {
  const target = draft.id ? `article:${draft.id}` : `new:${draft.type}`
  return `${DRAFT_BACKUP_PREFIX}:${scope}:${target}`
}

function readLocalBackup(key: string, expectedType: ContentDraft['type']): ContentDraftBackup | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ContentDraftBackup> | null
    if (!parsed || typeof parsed !== 'object') return null
    if (!parsed.draft || typeof parsed.draft !== 'object') return null
    if (!isContentDraftType(parsed.draft.type) || parsed.draft.type !== expectedType) return null
    if (typeof parsed.savedAt !== 'string' || !parsed.savedAt) return null
    if (typeof parsed.baseVersion !== 'number' || !Number.isFinite(parsed.baseVersion)) return null
    return {
      draft: cloneContentDraft(parsed.draft as ContentDraft),
      savedAt: parsed.savedAt,
      baseVersion: parsed.baseVersion
    }
  } catch {
    // 隐私模式 / localStorage 被禁 / 数据损坏：静默降级
    return null
  }
}

function writeLocalBackup(key: string, backup: ContentDraftBackup): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, JSON.stringify(backup))
  } catch {
    // 配额不足或隐私模式禁用存储时静默降级，不阻塞编辑
  }
}

function removeLocalBackup(key: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(key)
  } catch {
    // 静默降级
  }
}

/**
 * 并发编辑期间草稿保存成功后，把服务端新生成的子项 ID 回填到本地草稿，
 * 同时完整保留作者正在输入的文字和本地改动。
 */
function backfillServerChildIds(local: ContentDraft, latest: ContentDraft): void {
  if (local.type === 'VIDEO' && latest.type === 'VIDEO') {
    local.video.episodes.forEach((episode, index) => {
      const serverEpisode = latest.video.episodes[index]
      if (!episode.episodeId && serverEpisode?.episodeId && episode.videoAssetId === serverEpisode.videoAssetId) {
        episode.episodeId = serverEpisode.episodeId
      }
    })
  } else if (local.type === 'MUSIC' && latest.type === 'MUSIC') {
    local.music.tracks.forEach((track, index) => {
      const serverTrack = latest.music.tracks[index]
      if (!track.trackId && serverTrack?.trackId && track.audioAssetId === serverTrack.audioAssetId) {
        track.trackId = serverTrack.trackId
      }
    })
  } else if (local.type === 'GALLERY' && latest.type === 'GALLERY') {
    local.gallery.images.forEach((image, index) => {
      const serverImage = latest.gallery.images[index]
      if (!image.imageId && serverImage?.imageId && image.assetId === serverImage.assetId) {
        image.imageId = serverImage.imageId
      }
    })
  } else if (local.type === 'LITERATURE' && latest.type === 'LITERATURE') {
    local.literature.chapters.forEach((chapter, index) => {
      const serverChapter = latest.literature.chapters[index]
      if (!chapter.chapterId && serverChapter?.chapterId) {
        chapter.chapterId = serverChapter.chapterId
      }
    })
  }
}

export function useContentEditor(options: UseContentEditorOptions) {
  const config = useRuntimeConfig()
  const { currentUser } = useAuthSession()
  const serviceOptions: ContentAuthoringOptions = {
    apiBase: options.apiBase ?? config.public.apiBase,
    ...(options.fetcher ? { fetcher: options.fetcher } : {})
  }
  const createArticle = options.createArticle ?? createContentArticle
  const updateArticle = options.updateArticle ?? updateContentArticle
  const fetchArticle = options.fetchArticle ?? fetchEditableContentArticle
  const discardRevisionRequest = options.discardRevision ?? discardContentRevision
  const uuidFactory = options.uuidFactory ?? createUuid
  const autosaveEnabled = options.autosave ?? true
  const autosaveDelayMs = options.autosaveDelayMs ?? DEFAULT_AUTOSAVE_DELAY_MS
  const localBackupDelayMs = options.localBackupDelayMs ?? DEFAULT_LOCAL_BACKUP_DELAY_MS
  const dirtyCheckDelayMs = options.dirtyCheckDelayMs ?? DEFAULT_DIRTY_CHECK_DELAY_MS

  const draft = ref<ContentDraft>(cloneContentDraft(options.initialDraft)) as Ref<ContentDraft>
  const baseline = shallowRef<ContentDraft>(cloneContentDraft(draft.value))
  const editRevision = ref(0)
  const reconciledRevision = ref(0)
  const dirtyState = ref(false)
  const saving = ref(false)
  const submitting = ref(false)
  const reloading = ref(false)
  const discarding = ref(false)
  const needsReload = ref(false)
  const error = ref<unknown>(null)
  const validationIssues = ref<ContentDraftValidationIssue[]>([])
  const conflict = ref<ContentEditorConflict | null>(null)
  const lastSavedAt = ref<string | null>(null)
  const autosaveState = ref<ContentEditorAutosaveState>('idle')
  const recoverableDraft = ref<ContentDraftBackup | null>(null)

  let createOperation: { signature: string, key: string } | null = null
  const dirtyCheckTimer = useDebouncedTimer(dirtyCheckDelayMs)
  const localBackupTimer = useDebouncedTimer(localBackupDelayMs)
  const autosaveTimer = useDebouncedTimer(autosaveDelayMs)
  let suppressWatchDepth = 0
  let validationClearingArmed = false

  function withoutDraftWatch(fn: () => void) {
    suppressWatchDepth += 1
    try {
      fn()
    } finally {
      void nextTick(() => {
        suppressWatchDepth = Math.max(0, suppressWatchDepth - 1)
      })
    }
  }

  function resolveStorageScope(): string {
    if (options.storageScope !== undefined) return options.storageScope || 'anonymous'
    const userId = currentUser.value?.id
    return userId !== undefined && userId !== null && String(userId).trim() ? String(userId) : 'anonymous'
  }

  function currentBackupKey(target: Pick<ContentDraft, 'id' | 'type'> = draft.value): string {
    return buildDraftBackupKey(resolveStorageScope(), target)
  }

  const dirty = computed(() => dirtyState.value)
  const hasPendingDirtyCheck = computed(() => editRevision.value !== reconciledRevision.value)
  const busy = computed(() => saving.value || submitting.value || reloading.value || discarding.value)
  const version = computed(() => draft.value.version)

  // 初始化时检查是否有未保存的本地恢复草稿
  const initialBackupKey = currentBackupKey(draft.value)
  const existingBackup = readLocalBackup(initialBackupKey, draft.value.type)
  if (existingBackup) {
    if (isContentDraftDirty(existingBackup.draft, baseline.value)) {
      recoverableDraft.value = existingBackup
    } else {
      removeLocalBackup(initialBackupKey)
    }
  }

  function isInReviewStatus(target: ContentDraft = draft.value): boolean {
    return target.status === 'IN_REVIEW' || target.review.revision?.status === 'IN_REVIEW'
  }

  function applyDirtyState(isDirty: boolean) {
    dirtyState.value = isDirty
    if (isDirty) {
      if (recoverableDraft.value) recoverableDraft.value = null
      if (autosaveState.value === 'saved') autosaveState.value = 'idle'
    } else {
      localBackupTimer.cancel()
      autosaveTimer.cancel()
      if (!recoverableDraft.value) removeLocalBackup(currentBackupKey())
    }
  }

  function reconcileDirty(force = false): boolean {
    dirtyCheckTimer.cancel()
    if (!force && reconciledRevision.value === editRevision.value) {
      return dirtyState.value
    }
    reconciledRevision.value = editRevision.value
    const isDirty = isContentDraftDirty(draft.value, baseline.value)
    applyDirtyState(isDirty)
    return isDirty
  }

  function flushDirtyCheck(): boolean {
    return reconcileDirty(true)
  }

  function canRunBackgroundAutosave(): boolean {
    if (!autosaveEnabled) return false
    const isDirty = reconcileDirty(false)
    if (!isDirty || busy.value || needsReload.value || conflict.value) return false
    if (isInReviewStatus(draft.value)) return false
    if (options.canAutosave && !options.canAutosave()) return false
    return validateContentDraft(draft.value, 'draft', options.validationContext?.() ?? {}).valid
  }

  function performLocalBackup(isDirty: boolean) {
    localBackupTimer.cancel()
    const key = currentBackupKey()
    if (isDirty) {
      writeLocalBackup(key, {
        draft: cloneContentDraft(draft.value),
        savedAt: new Date().toISOString(),
        baseVersion: draft.value.version
      })
    } else if (!recoverableDraft.value) {
      removeLocalBackup(key)
    }
  }

  function flushLocalBackup() {
    performLocalBackup(flushDirtyCheck())
  }

  function scheduleLocalBackup(isDirty: boolean) {
    localBackupTimer.cancel()
    if (!isDirty) {
      if (!recoverableDraft.value) removeLocalBackup(currentBackupKey())
      return
    }
    localBackupTimer.schedule(() => {
      performLocalBackup(reconcileDirty(false))
    })
  }

  function scheduleAutosave(isDirty: boolean) {
    autosaveTimer.cancel()
    if (!autosaveEnabled || !isDirty || needsReload.value || conflict.value || isInReviewStatus(draft.value)) return
    autosaveTimer.schedule(() => {
      if (!canRunBackgroundAutosave()) return
      void run('DRAFT', { background: true }).catch(() => {
        // 后台自动保存失败时保留本地备份并由状态栏反馈，不抛出未捕获异常
      })
    })
  }

  function armValidationClearing() {
    validationClearingArmed = false
    void nextTick(() => {
      if (validationIssues.value.length > 0 || error.value instanceof ContentDraftValidationError) {
        validationClearingArmed = true
      }
    })
  }

  watch(draft, () => {
    if (suppressWatchDepth > 0) return
    if (validationClearingArmed) {
      if (validationIssues.value.length > 0) validationIssues.value = []
      if (error.value instanceof ContentDraftValidationError) error.value = null
      validationClearingArmed = false
    }
    editRevision.value += 1
    dirtyCheckTimer.schedule(() => {
      reconcileDirty(false)
    })
    scheduleLocalBackup(true)
    scheduleAutosave(true)
  }, { deep: true })

  function markSaved(nextDraft = draft.value) {
    dirtyCheckTimer.cancel()
    baseline.value = cloneContentDraft(nextDraft)
    dirtyState.value = false
    reconciledRevision.value = editRevision.value
  }

  function replaceDraft(nextDraft: ContentDraft) {
    validationClearingArmed = false
    dirtyCheckTimer.cancel()
    localBackupTimer.cancel()
    autosaveTimer.cancel()
    const previousKey = currentBackupKey()
    withoutDraftWatch(() => {
      draft.value = cloneContentDraft(nextDraft)
      error.value = null
      validationIssues.value = []
      conflict.value = null
      needsReload.value = false
      recoverableDraft.value = null
      createOperation = null
      markSaved(draft.value)
    })
    removeLocalBackup(previousKey)
    const nextKey = currentBackupKey(draft.value)
    if (nextKey !== previousKey) removeLocalBackup(nextKey)
  }

  function restoreRecoveryDraft() {
    const recovery = recoverableDraft.value
    if (!recovery) return
    const restored = cloneContentDraft(recovery.draft)
    // 保留当前服务端版本的身份与只读审核状态，确保恢复后处于脏状态并可正常保存
    if (draft.value.id) restored.id = draft.value.id
    restored.version = draft.value.version
    restored.status = draft.value.status
    restored.review = JSON.parse(JSON.stringify(draft.value.review))
    validationClearingArmed = false
    recoverableDraft.value = null
    error.value = null
    validationIssues.value = []
    conflict.value = null
    draft.value = restored
    reconcileDirty(true)
  }

  function discardRecoveryDraft() {
    recoverableDraft.value = null
    removeLocalBackup(currentBackupKey())
  }

  function validate(mode: 'draft' | 'submit') {
    const result = validateContentDraft(draft.value, mode, options.validationContext?.() ?? {})
    validationIssues.value = result.issues
    if (!result.valid) {
      armValidationClearing()
      throw new ContentDraftValidationError(result.issues)
    }
    validationClearingArmed = false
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

  async function run(status: ContentWriteStatus, runOptions: { background?: boolean } = {}): Promise<ContentWriteResponse> {
    const isSubmit = status === 'PUBLISHED'
    const isBackground = Boolean(runOptions.background)
    const state = isSubmit ? submitting : saving
    if (busy.value) throw new Error('Content editor is busy')
    if (needsReload.value) throw new ContentEditorRefreshError()

    flushDirtyCheck()
    autosaveTimer.cancel()
    if (!isBackground) error.value = null
    conflict.value = null
    try {
      validate(isSubmit ? 'submit' : 'draft')
    } catch (caught) {
      if (!isBackground) {
        error.value = caught
      }
      throw caught
    }

    state.value = true
    if (!isSubmit) autosaveState.value = 'saving'
    const previousBackupKey = currentBackupKey()
    const submittedDraft = cloneContentDraft(draft.value)
    try {
      const response = await persist(status)
      const changedDuringPersist = isContentDraftDirty(draft.value, submittedDraft)
      withoutDraftWatch(() => {
        draft.value.id = response.articleId
        draft.value.version = response.version
      })
      createOperation = null
      // Generated child IDs and review status belong to the server. Reusing an
      // ID-less draft would delete/recreate episodes, tracks and their relations.
      // 取回期间编辑器仍处于保存中（busy），不会有第二次写入；只有取回失败或提交期间本地又改过，
      // 才进入「需要重新载入」——草稿保存期间的并发输入直接合并版本与子项 ID，不打断输入。
      const pendingDraft = cloneContentDraft(draft.value)
      try {
        const latest = await fetchArticle(response.articleId, serviceOptions)
        const changedDuringSave = changedDuringPersist || isContentDraftDirty(draft.value, pendingDraft)
        if (changedDuringSave) {
          if (isSubmit) throw new ContentEditorRefreshError()
          withoutDraftWatch(() => {
            backfillServerChildIds(draft.value, latest)
            draft.value.status = latest.status
            draft.value.review = JSON.parse(JSON.stringify(latest.review))
            baseline.value = cloneContentDraft(carryOverLocalDraftState(latest, submittedDraft))
          })
          const isDirtyAfterMerge = reconcileDirty(true)
          const savedTimestamp = new Date().toISOString()
          lastSavedAt.value = savedTimestamp
          autosaveState.value = 'saved'
          const nextBackupKey = currentBackupKey(draft.value)
          if (nextBackupKey !== previousBackupKey) removeLocalBackup(previousBackupKey)
          if (isDirtyAfterMerge) {
            writeLocalBackup(nextBackupKey, {
              draft: cloneContentDraft(draft.value),
              savedAt: savedTimestamp,
              baseVersion: draft.value.version
            })
            scheduleAutosave(true)
          } else {
            removeLocalBackup(nextBackupKey)
          }
          return response
        }
        // 小说已打开的正文、章节的本地标识接回去：正在写的那一章不会因为保存而重新加载、丢掉光标
        replaceDraft(carryOverLocalDraftState(latest, draft.value))
        if (previousBackupKey !== currentBackupKey(draft.value)) removeLocalBackup(previousBackupKey)
        lastSavedAt.value = new Date().toISOString()
        autosaveState.value = 'saved'
      } catch (cause) {
        needsReload.value = true
        throw cause instanceof ContentEditorRefreshError ? cause : new ContentEditorRefreshError(cause)
      }
      return response
    } catch (caught) {
      if (!isBackground || (caught instanceof ApiError && caught.status === 409) || caught instanceof ContentEditorRefreshError) {
        error.value = caught
      }
      if (!isSubmit) autosaveState.value = 'error'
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
      autosaveState.value = 'idle'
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
      autosaveState.value = 'idle'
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
    hasPendingDirtyCheck,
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
    lastSavedAt,
    autosaveState,
    recoverableDraft,
    save,
    submit,
    reload,
    discardRevision,
    replaceDraft,
    restoreRecoveryDraft,
    discardRecoveryDraft,
    flushDirtyCheck,
    flushLocalBackup
  }
}
