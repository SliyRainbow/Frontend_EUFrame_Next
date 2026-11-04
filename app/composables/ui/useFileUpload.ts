/**
 * 站内小图上传（头像、横幅、帖子与评论配图、商品评价图、店铺头像、装扮图、主题背景）：函数级实例，
 * 每个上传交互各持一份。
 *
 * 与作品素材走同一条分片上传管线：文件存进后台「存储位置」里设的默认上传位置，拿回的是站内地址
 * `/api/content/media-assets/{id}/content`，每次由内容端点鉴权交付，没有能拿去别处直接打开的直链。
 * 默认公开展示（存好即是公开素材）；只给自己看的图（主题背景）传 `visibility: 'private'`。
 */
import { computed, ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useUploadPolicy } from '../system/useUploadPolicy'
import { mediaAssetContentUrl } from '../../utils/media-asset-url'

export interface UploadOptions {
  /** 关掉前端预检（如调用方自行预检）。 */
  skipValidation?: boolean
  /** 只给自己看的图选 private；默认公开展示。 */
  visibility?: 'public' | 'private'
}

export function useFileUpload() {
  const { isAuthenticated } = useAuthSession()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const policy = useUploadPolicy()

  const uploading = ref(false)
  const error = ref<unknown>(null)
  const lastUrl = ref<string | null>(null)
  /** 选文件框的 accept，随站点设置更新 */
  const accept = computed(() => policy.accept('siteImage'))

  async function upload(file: File, opts: UploadOptions = {}): Promise<string> {
    if (!isAuthenticated.value) throw new Error('未登录')
    if (!opts.skipValidation) {
      // 按后台「上传设置」里站内小图的格式与大小早失败、提示用户；后端还会按同一规则核验，并核对文件头与尺寸
      const problem = policy.problem(file, 'siteImage')
      if (problem) {
        const e = new Error(problem)
        error.value = e
        throw e
      }
    }
    uploading.value = true
    error.value = null
    try {
      // 上传管线只在浏览器里用得到，不进服务端渲染的包
      const { UploadTask } = await import('../../runtime/media-upload.client')
      const task = new UploadTask(file, {
        mediaKind: 'IMAGE',
        purpose: opts.visibility === 'private' ? 'PRIVATE_IMAGE' : 'PUBLIC_IMAGE',
        apiBase,
        // 小图一次传完，不记待续传的上传
        storage: null
      })
      await task.start()
      const assetId = task.completion?.assetId
      if (task.status !== 'completed' || !assetId) throw task.error ?? new Error('图片上传失败')
      const url = mediaAssetContentUrl(assetId)
      lastUrl.value = url
      return url
    } catch (err) {
      error.value = err
      throw err
    } finally {
      uploading.value = false
    }
  }

  return { uploading, error, lastUrl, upload, accept }
}
