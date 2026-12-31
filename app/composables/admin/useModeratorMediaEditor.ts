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

/** 返回与相邻元素交换后的新数组；若索引越界则返回 `null`。 */
export function swapAdjacentItem<T>(items: readonly T[], index: number, delta: -1 | 1): T[] | null {
  const target = index + delta
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return null
  const next = [...items]
  const current = next[index]
  const other = next[target]
  if (current === undefined || other === undefined) return null
  next[index] = other
  next[target] = current
  return next
}
