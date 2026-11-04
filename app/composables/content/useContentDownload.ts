import { ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useAuthNavigation } from '../auth/useAuthNavigation'
import { useFeedback } from '../ui/useFeedback'
import { fetchDownloadUrl } from '../../features/content/api/content-download'
import type { DownloadResource, DownloadResourceGroup } from '../../features/content/model/content-download'

const delay = (ms: number) => (ms > 0 ? new Promise<void>(resolve => setTimeout(resolve, ms)) : Promise.resolve())

/**
 * 通用下载弹窗状态与执行。
 *
 * 结构与 useReportDialog 对齐：各详情页只把 buildDownloadManifest 得到的分组 open 进来，
 * 弹窗负责勾选，本 composable 负责「逐个向 /download-url 换取预签名 URL 并触发浏览器下载」。
 * 未登录先在前端给出登录去向（后端也会强制）；限流/鉴权失败的 toast 由全局 http-errors 插件兜底。
 */
export function useContentDownload(options: { interDownloadDelayMs?: number } = {}) {
  const { t } = useI18n()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const { isAuthenticated } = useAuthSession()
  const { goToAuthPage } = useAuthNavigation()
  const feedback = useFeedback()
  const interDownloadDelayMs = options.interDownloadDelayMs ?? 600

  const groups = ref<DownloadResourceGroup[]>([])
  const isOpen = ref(false)
  const downloading = ref(false)

  function open(next: DownloadResourceGroup[]) {
    groups.value = next
    isOpen.value = true
  }

  function close() {
    if (downloading.value) return
    isOpen.value = false
  }

  async function download(resources: DownloadResource[]) {
    if (downloading.value || !resources.length) return
    if (!isAuthenticated.value) {
      void goToAuthPage('login')
      return
    }
    downloading.value = true
    try {
      for (const resource of resources) {
        const grant = await fetchDownloadUrl(resource.assetId, { apiBase })
        triggerBrowserDownload(grant.url)
        // 顺序逐个：给浏览器时间处理"多文件下载"，也让每次都独立经过后端限流闸门。
        await delay(interDownloadDelayMs)
      }
      feedback.success(t('download.feedback.started'))
      isOpen.value = false
    } catch {
      // 401/429 等 ApiError 已由全局 http-errors 插件 toast；保持弹窗打开便于用户重试。
    } finally {
      downloading.value = false
    }
  }

  return { groups, isOpen, downloading, open, close, download }
}

/**
 * 触发浏览器下载。不设 download 属性：跨域预签名 URL 上它会被忽略，
 * 真实文件名由后端 Content-Disposition 决定；附件响应本身不会导致页面跳转。
 * 不加 noreferrer：媒体网关只放行本站发起的下载，不支持 Fetch Metadata 的老浏览器只能靠 Referer 认出本站。
 */
function triggerBrowserDownload(url: string) {
  if (typeof document === 'undefined' || !url) return
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.rel = 'noopener'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
}
