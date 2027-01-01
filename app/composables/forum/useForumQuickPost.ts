import { computed, getCurrentScope, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useSiteSettings } from '../system/useSiteSettings'
import { useCurrentUserProfile } from '../user/useCurrentUserProfile'
import { useFileUpload } from '../ui/useFileUpload'
import { useRequestScope } from '../ui/useRequestScope'
import { ApiError } from '../../services/http'
import { resolveErrorMessage } from '../../utils/errorMessage'
import { FORUM_SUBJECT_MAX_LENGTH } from '../../features/forum/model/subject'
import { createForumTopic, type ForumBoard, type ForumTopicDetail, type ForumTopicType } from '../../features/forum/api/forum'
import {
  canPostToForumBoard, forumTitleError, quickPostPayload, QUICK_POST_IMAGE_LIMIT, QUICK_POST_TEXT_LIMIT
} from '../../features/forum/model/topicWriting'
import { useForumQuickPostHandoff } from './useForumQuickPostHandoff'
import { batchUploadSlots } from '../../runtime/mediaUploadSlots.client'

interface QuickPostImage {
  id: number
  name: string
  url: string
  state: 'uploading' | 'ready' | 'failed'
  error: string | null
}

/** 快速发帖的本地草稿、上传与提交状态；不同账号及已卸载页面之间不共享草稿。 */
export function useForumQuickPost(options: {
  boards: Ref<ForumBoard[]>
  activeBoard: Ref<string | null>
  activeSubject?: Ref<string>
  canModerate: (slug: string) => boolean
}) {
  const { t } = useI18n()
  const { sessionKey, isAuthenticated, isBackoffice, currentUser } = useAuthSession()
  const siteSettings = useSiteSettings()
  const { profile } = useCurrentUserProfile()
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const identity = computed(() => JSON.stringify([sessionKey.value, isAuthenticated.value]))
  const requests = useRequestScope(identity)
  const uploader = useFileUpload()
  const handoff = useForumQuickPostHandoff()
  const board = ref(options.activeBoard.value ?? '')
  const type = ref<ForumTopicType>('DISCUSSION')
  const title = ref('')
  const topicName = ref(options.activeSubject?.value ?? '')
  const inheritedSubject = ref(topicName.value)
  const text = ref('')
  const images = shallowRef<QuickPostImage[]>([])
  const cover = ref('')
  const submitting = ref(false)
  const error = ref<string | null>(null)
  const result = shallowRef<ForumTopicDetail | null>(null)
  const files = new Map<number, File>()
  let imageId = 0

  const dirty = computed(() => Boolean(title.value || text.value || images.value.length || topicName.value !== inheritedSubject.value))
  const uploading = computed(() => images.value.some(image => image.state === 'uploading'))
  const busy = computed(() => submitting.value || uploading.value)
  const selectedBoard = computed(() => options.boards.value.find(item => item.slug === board.value))
  const allowed = (item: ForumBoard) => canPostToForumBoard(item, currentUser.value?.role ?? '', options.canModerate(item.slug))
  const postableBoards = computed(() => options.boards.value.filter(allowed))
  const boardAllowed = computed(() => Boolean(selectedBoard.value && allowed(selectedBoard.value)))
  const canBypassCommunityPolicy = computed(() =>
    Boolean(isBackoffice?.value) || Boolean(selectedBoard.value && options.canModerate(selectedBoard.value.slug))
  )
  const postingRestrictionReason = computed<string | null>(() => {
    if (!isAuthenticated.value || canBypassCommunityPolicy.value) return null
    const policy = siteSettings.community.value
    if (!policy.allowNewThreads) return t('forum.policy.newThreadsClosed')
    if (policy.minLevelToPost > 0 && profile.value && profile.value.level < policy.minLevelToPost) {
      return t('forum.policy.minLevelRequired', { level: policy.minLevelToPost })
    }
    return null
  })

  function clear() {
    title.value = ''
    topicName.value = options.activeSubject?.value ?? ''
    inheritedSubject.value = topicName.value
    text.value = ''
    type.value = 'DISCUSSION'
    images.value = []
    files.clear()
    cover.value = ''
    error.value = null
  }

  watch(identity, () => {
    handoff.clear()
    clear()
    topicName.value = ''
    inheritedSubject.value = ''
    board.value = options.activeBoard.value ?? ''
    result.value = null
    submitting.value = false
  }, { flush: 'sync' })
  watch(options.activeBoard, (value) => {
    if (!dirty.value && !busy.value) board.value = value ?? ''
  })
  if (options.activeSubject) watch(options.activeSubject, (value) => {
    if (!dirty.value && !busy.value) { topicName.value = value; inheritedSubject.value = value }
  })
  if (getCurrentScope()) onScopeDispose(() => files.clear())

  function patchImage(id: number, values: Partial<QuickPostImage>) {
    images.value = images.value.map(image => image.id === id ? { ...image, ...values } : image)
  }

  async function uploadImage(id: number, autoCover = true) {
    const file = files.get(id)
    if (!file) return
    const request = requests.begin()
    patchImage(id, { state: 'uploading', error: null })
    try {
      const url = await uploader.upload(file)
      if (!request.current()) return
      patchImage(id, { url, state: 'ready' })
      if (autoCover && !cover.value) cover.value = url
      files.delete(id)
    } catch (reason) {
      if (reason instanceof ApiError) reason.silent = true
      if (request.current()) patchImage(id, { state: 'failed', error: resolveErrorMessage(reason, t, 'forum.quickPost.imageFailed') })
    } finally {
      request.finish()
    }
  }

  async function addImages(selected: File[]) {
    if (!isAuthenticated.value || busy.value || !selected.length) return
    if (images.value.length + selected.length > QUICK_POST_IMAGE_LIMIT) {
      error.value = t('forum.quickPost.imageLimit', { count: QUICK_POST_IMAGE_LIMIT })
      return
    }
    const request = requests.begin()
    error.value = null
    const additions = selected.map((file) => {
      const id = ++imageId
      files.set(id, file)
      return { id, name: file.name, url: '', state: 'uploading' as const, error: null }
    })
    images.value = [...images.value, ...additions]
    try {
      await Promise.all(additions.map(image =>
        batchUploadSlots.run(async () => {
          if (!request.current()) return
          await uploadImage(image.id, false)
        })
      ))
      if (request.current() && !cover.value) {
        cover.value = images.value.find(image => image.state === 'ready')?.url ?? ''
      }
    } finally { request.finish() }
  }

  function removeImage(id: number) {
    if (busy.value) return
    error.value = null
    const removed = images.value.find(image => image.id === id)
    images.value = images.value.filter(image => image.id !== id)
    files.delete(id)
    if (removed?.url === cover.value) cover.value = images.value.find(image => image.state === 'ready')?.url ?? ''
  }

  async function retryImage(id: number) {
    if (!isAuthenticated.value || busy.value || !images.value.some(image => image.id === id && image.state === 'failed')) return
    error.value = null
    await uploadImage(id)
  }

  function validationError(): string | null {
    if (postingRestrictionReason.value) return postingRestrictionReason.value
    if (!selectedBoard.value) return t('forum.quickPost.boardRequired')
    if (!boardAllowed.value) return t('forum.quickPost.boardForbidden')
    const invalidTitle = forumTitleError(title.value)
    if (invalidTitle) return t(invalidTitle)
    if (topicName.value.trim().length > FORUM_SUBJECT_MAX_LENGTH) return t('forum.subject.nameTooLong')
    if (!text.value.trim()) return t('forum.editor.contentRequired')
    if (text.value.length > QUICK_POST_TEXT_LIMIT) return t('forum.quickPost.textLimit', { count: QUICK_POST_TEXT_LIMIT })
    if (images.value.some(image => image.state !== 'ready')) return t('forum.quickPost.resolveImages')
    return null
  }

  async function submit(): Promise<ForumTopicDetail | null> {
    if (!isAuthenticated.value || busy.value) return null
    error.value = validationError()
    if (error.value) return null
    const request = requests.begin()
    const payload = quickPostPayload({
      board: board.value, title: title.value, topicName: topicName.value, text: text.value, type: type.value,
      images: images.value.map(image => image.url), cover: cover.value
    })
    submitting.value = true
    result.value = null
    try {
      const created = await createForumTopic(payload, { apiBase, signal: request.signal })
      if (!request.current()) return null
      clear()
      result.value = created
      return created
    } catch (reason) {
      if (reason instanceof ApiError) reason.silent = true
      if (request.current()) error.value = resolveErrorMessage(reason, t, 'forum.quickPost.submitFailed')
      return null
    } finally {
      if (request.current()) submitting.value = false
      request.finish()
    }
  }

  return {
    board, type, title, topicName, text, images, cover, error, result, dirty, busy, uploading, submitting,
    selectedBoard, postableBoards, boardAllowed, postingRestrictionReason,
    accept: uploader.accept, clear, addImages, removeImage, retryImage, submit
  }
}
