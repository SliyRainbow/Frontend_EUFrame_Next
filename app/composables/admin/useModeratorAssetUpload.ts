import { computed, nextTick, ref } from 'vue'
import { useI18n } from '#imports'
import { useMediaUpload } from '../media/useMediaUpload'
import { useUploadPolicy } from '../system/useUploadPolicy'
import type { UploadCategoryKey } from '../../types/system'
import { resolveErrorMessage } from '../../utils/errorMessage'
import { fileExtension } from '../../utils/uploadPolicy'

export interface UploadedModeratorAsset {
  assetId: string
  filename: string
  category: UploadCategoryKey
  previewUrl: string
}

interface PendingPick {
  categories: readonly UploadCategoryKey[]
  onUploaded: (uploaded: UploadedModeratorAsset) => void
}

/**
 * 审核员修订工作区共用单文件直传调度器：
 * 统一校验系统上传白名单与体积上限，上传成功后回传新素材 ID、原始文件名与即时预览地址。
 */
export function useModeratorAssetUpload() {
  const { t } = useI18n()
  const { createTask } = useMediaUpload()
  const uploadPolicy = useUploadPolicy()

  const fileInput = ref<HTMLInputElement | null>(null)
  const pendingPick = ref<PendingPick | null>(null)
  const uploading = ref(false)
  const uploadMessage = ref('')

  const acceptAttribute = computed(() => {
    const categories = pendingPick.value?.categories ?? []
    return categories.map(category => uploadPolicy.accept(category)).filter(Boolean).join(',')
  })

  async function pickAndUpload(
    categories: readonly UploadCategoryKey[],
    onUploaded: (uploaded: UploadedModeratorAsset) => void
  ): Promise<void> {
    if (uploading.value) return
    pendingPick.value = { categories, onUploaded }
    uploadMessage.value = ''
    await nextTick()
    fileInput.value?.click()
  }

  function resolveCategory(file: File, allowed: readonly UploadCategoryKey[]): UploadCategoryKey | null {
    if (allowed.length === 1) return allowed[0] ?? null
    const ext = fileExtension(file.name)
    return allowed.find(category => uploadPolicy.rule(category).extensions.includes(ext)) ?? null
  }

  async function onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    const target = pendingPick.value
    if (!file || !target) return

    const category = resolveCategory(file, target.categories)
    const problem = category
      ? uploadPolicy.problem(file, category)
      : t('admin.content.review.mediaEditor.upload.unsupported', { name: file.name })
    if (!category || problem) {
      uploadMessage.value = problem
      return
    }

    uploading.value = true
    uploadMessage.value = t('admin.content.review.mediaEditor.upload.uploading', { name: file.name })
    try {
      const task = createTask(file, category.toUpperCase())
      await task.start()
      const rawId = task.completion?.assetId ?? task.session?.assetId
      if (!rawId) {
        throw new Error(t('admin.content.review.mediaEditor.upload.missingAsset'))
      }
      const assetId = String(rawId)
      target.onUploaded({
        assetId,
        filename: file.name,
        category,
        previewUrl: `/api/v1/media/${encodeURIComponent(assetId)}/content`
      })
      uploadMessage.value = t('admin.content.review.mediaEditor.upload.done', { name: file.name })
    } catch (error) {
      uploadMessage.value = resolveErrorMessage(error, t, 'admin.content.review.mediaEditor.upload.failed')
    } finally {
      uploading.value = false
    }
  }

  return {
    fileInput,
    acceptAttribute,
    uploading,
    uploadMessage,
    pickAndUpload,
    onFileSelected
  }
}
