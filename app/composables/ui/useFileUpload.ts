/**
 * 文件上传：函数级实例。每个上传交互（头像、横幅、未来的资源封面…）各持一份。
 */
import { ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { uploadFile } from '../../services/user/upload'
import { validateImageFile, type FileValidationOptions } from '../../utils/formValidation'
import { useAuthSession } from '../auth/useAuthSession'

export interface UploadOptions extends FileValidationOptions {
  /** 关掉前端校验（如调用方自行预检）。 */
  skipValidation?: boolean
}

export function useFileUpload() {
  const { isAuthenticated } = useAuthSession()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const { t } = useI18n()

  const uploading = ref(false)
  const error = ref<unknown>(null)
  const lastUrl = ref<string | null>(null)

  async function upload(file: Blob, opts: UploadOptions = {}): Promise<string> {
    if (!isAuthenticated.value) throw new Error('未登录')
    if (!opts.skipValidation) {
      // 默认按图片白名单 + 5MB 上限校验。后端 LocalStorageService 还会再校验一次路径，
      // 这里属于"早失败 + 提示用户"的客户端体验层。
      const validationError = validateImageFile(file, t, opts)
      if (validationError) {
        const e = new Error(validationError)
        error.value = e
        throw e
      }
    }
    uploading.value = true
    error.value = null
    try {
      const url = await uploadFile(file, { apiBase })
      lastUrl.value = url
      return url
    } catch (err) {
      error.value = err
      throw err
    } finally {
      uploading.value = false
    }
  }

  return { uploading, error, lastUrl, upload }
}
