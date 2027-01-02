import { computed, ref, toValue, type MaybeRefOrGetter } from 'vue'
import { useI18n } from '#imports'
import { DOWNLOAD_POLICIES, isDownloadPolicy, type DownloadPolicy } from '../../features/content/model/downloadSettings'
import { textOf } from '../../utils/controlValue'

export interface UseModeratorMediaEditorOptions {
  policies: MaybeRefOrGetter<Record<string, DownloadPolicy>>
  assetNames: MaybeRefOrGetter<Record<string, string>>
  previewUrls?: MaybeRefOrGetter<Record<string, string>>
  onPolicyChange: (assetId: string, policy: DownloadPolicy) => void
}

/**
 * 审核员修订工作区共用媒体编辑器辅助逻辑：
 * 统一提供下载权限选项、单资产下载权限读写、资产显示名称与缩略图回退地址。
 */
export function useModeratorMediaEditor(options: UseModeratorMediaEditorOptions) {
  const { t } = useI18n()
  const brokenThumbs = ref<Record<string, boolean>>({})

  const policyOptions = computed(() => DOWNLOAD_POLICIES.map(value => ({
    value,
    label: t(`download.settings.policies.${value}`)
  })))

  function policyOf(assetId: string): DownloadPolicy {
    return (assetId && toValue(options.policies)[assetId]) || 'ALLOW'
  }

  function setPolicy(assetId: string, event: Event): void {
    const next = textOf(event)
    if (assetId && isDownloadPolicy(next)) {
      options.onPolicyChange(assetId, next)
    }
  }

  function assetLabel(assetId: string): string {
    if (!assetId) return '—'
    return toValue(options.assetNames)[assetId] || `#${assetId}`
  }

  function thumbUrl(assetId: string): string {
    if (!assetId || brokenThumbs.value[assetId]) return ''
    const previewUrls = options.previewUrls ? toValue(options.previewUrls) : undefined
    return previewUrls?.[assetId] || `/api/v1/media/${encodeURIComponent(assetId)}/content`
  }

  return {
    policyOptions,
    policyOf,
    setPolicy,
    assetLabel,
    brokenThumbs,
    thumbUrl
  }
}

export { swapAdjacentItem } from '../../utils/listOrder'
