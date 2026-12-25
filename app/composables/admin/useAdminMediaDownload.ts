import { ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useFeedback } from '../ui/useFeedback'
import { fetchDownloadUrl } from '../../features/content/api/download'

/**
 * 后台审核与治理台专用的媒体资产授权下载器。
 *
 * 站内 `/api/v1/media/{id}/content` 仅面向页面内嵌标签（`Sec-Fetch-Dest: image|video|audio`），
 * 顶层新标签页直连会被 `MediaRequestPolicy` 与边缘网关拦截（返回 403 或 `{"error":"embedding"}`）。
 * 审核员下载附件、安装包或原始素材时，统一先凭登录态向 `/api/v1/media/{id}/grants` 申请短效 `ATTACHMENT` 许可，
 * 再以保留本站来源元数据的隐藏锚点触发浏览器原生下载（不附加 `noreferrer`）。
 */
export function useAdminMediaDownload() {
  const { t } = useI18n()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const feedback = useFeedback()
  const downloadingIds = ref<Set<string>>(new Set())

  function isDownloading(assetId: string): boolean {
    return downloadingIds.value.has(assetId)
  }

  async function downloadMediaAsset(assetId: string, articleId?: string): Promise<void> {
    const normalizedId = String(assetId || '').trim()
    if (!normalizedId || downloadingIds.value.has(normalizedId)) return

    const next = new Set(downloadingIds.value)
    next.add(normalizedId)
    downloadingIds.value = next

    try {
      const grant = await fetchDownloadUrl(normalizedId, {
        apiBase,
        ...(articleId ? { articleId } : {})
      })
      triggerAuthorizedDownload(grant.url)
      feedback.success(t('download.feedback.started'))
    } catch {
      // 鉴权/限流/资源缺失等 ApiError 已由全局 http-errors 插件统一弹出错误提示
    } finally {
      const updated = new Set(downloadingIds.value)
      updated.delete(normalizedId)
      downloadingIds.value = updated
    }
  }

  return {
    isDownloading,
    downloadMediaAsset
  }
}

function triggerAuthorizedDownload(url: string) {
  if (typeof document === 'undefined' || !url) return
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.rel = 'noopener'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
}
