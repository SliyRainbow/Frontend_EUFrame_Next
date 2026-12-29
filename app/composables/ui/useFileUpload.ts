/**
 * 站内小图上传（头像、横幅、帖子与评论配图、商品评价图、店铺头像、装扮图、主题背景）：函数级实例，
 * 每个上传交互各持一份。
 *
 * 与作品素材走同一条分片上传管线：文件存进后台「存储位置」里设的默认上传位置，拿回的是站内地址
 * `/api/v1/media/{id}/content`，每次由内容端点鉴权交付，没有能拿去别处直接打开的直链。
 * 默认公开展示（存好即是公开素材）；只给自己看的图（主题背景）传 `visibility: 'private'`。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useUploadPolicy } from '../system/useUploadPolicy'
import { useRequestScope } from './useRequestScope'
import type { UploadTask } from '../../runtime/mediaUpload.client'
import { mediaAssetContentUrl } from '../../utils/mediaAssetUrl'

export interface UploadOptions {
  /** 关掉前端预检（如调用方自行预检）。 */
  skipValidation?: boolean
  /** 只给自己看的图选 private；默认公开展示。 */
  visibility?: 'public' | 'private'
}

export function useFileUpload() {
  const { t } = useI18n()
  const auth = useAuthSession()
  const isAuthenticated = auth.isAuthenticated ?? computed(() => true)
  const sessionKey = auth.sessionKey ?? ref('guest')
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const policy = useUploadPolicy()

  const identity = computed(() => JSON.stringify([sessionKey.value, isAuthenticated.value]))
  const requests = useRequestScope(identity)
  const activeCount = ref(0)
  const uploading = computed(() => activeCount.value > 0)
  const error = ref<unknown>(null)
  const lastUrl = ref<string | null>(null)
  /** 选文件框的 accept，随站点设置更新 */
  const accept = computed(() => policy.accept('siteImage'))
  watch(identity, () => {
    activeCount.value = 0
    error.value = null
    lastUrl.value = null
  }, { flush: 'sync' })

  async function upload(file: File, opts: UploadOptions = {}): Promise<string> {
    if (!isAuthenticated.value) throw new Error(t('common.errors.notLoggedIn'))
    if (!opts.skipValidation) {
      // 头像、Banner 等共用全局格式与图片大小规则；后端另行核对文件头和像素尺寸。
      const problem = policy.problem(file, 'siteImage')
      if (problem) {
        const e = new Error(problem)
        error.value = e
        throw e
      }
    }
    const operation = requests.begin()
    if (!operation.current()) { operation.finish(); throw new DOMException('Upload canceled', 'AbortError') }
    let task: UploadTask | undefined
    const dispose = () => { task?.dispose() }
    operation.signal.addEventListener('abort', dispose, { once: true })
    activeCount.value++
    error.value = null
    try {
      // 上传管线只在浏览器里用得到，不进服务端渲染的包
      const { UploadTask } = await import('../../runtime/mediaUpload.client')
      if (!operation.current()) throw new DOMException('Upload canceled', 'AbortError')
      task = new UploadTask(file, {
        mediaKind: 'IMAGE',
        purpose: opts.visibility === 'private' ? 'PRIVATE_IMAGE' : 'PUBLIC_IMAGE',
        apiBase,
        // 小图一次传完，不记待续传的上传
        storage: null
      })
      await task.start()
      if (!operation.current()) throw new DOMException('Upload canceled', 'AbortError')
      const assetId = task.completion?.assetId
      if (task.status !== 'completed' || !assetId) throw task.error ?? new Error(t('common.errors.imageUploadFailed'))
      const url = mediaAssetContentUrl(assetId)
      lastUrl.value = url
      return url
    } catch (err) {
      if (!operation.current()) throw new DOMException('Upload canceled', 'AbortError')
      error.value = err
      throw err
    } finally {
      if (operation.current()) activeCount.value--
      operation.signal.removeEventListener('abort', dispose)
      operation.finish()
    }
  }

  return { uploading, error, lastUrl, upload, accept }
}
