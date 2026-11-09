import { computed, getCurrentScope, onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useAuthNavigation } from '../auth/useAuthNavigation'
import { useFeedback } from '../ui/useFeedback'
import { fetchDownloadUrl } from '../../features/content/api/content-download'
import { fetchLiteratureExport } from '../../features/content/api/literature-export'
import { useRequestScope } from '../ui/useRequestScope'
import { ApiError } from '../../services/http'
import type { DownloadResource, DownloadResourceGroup } from '../../features/content/model/content-download'

const delay = (ms: number) => (ms > 0 ? new Promise<void>(resolve => setTimeout(resolve, ms)) : Promise.resolve())

/**
 * 通用下载弹窗状态与执行。
 *
 * 结构与 useReportDialog 对齐：各详情页只把 buildDownloadManifest 得到的分组 open 进来，
 * 弹窗负责勾选，本 composable 按顺序取得媒体下载地址或生成的电子书，并触发浏览器下载。
 * 未登录先在前端给出登录去向（后端也会强制）；限流/鉴权失败的 toast 由全局 http-errors 插件兜底。
 */
export function useContentDownload(options: { interDownloadDelayMs?: number, identity?: MaybeRefOrGetter<string> } = {}) {
  const { t } = useI18n()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const { isAuthenticated, sessionKey } = useAuthSession()
  const { goToAuthPage } = useAuthNavigation()
  const feedback = useFeedback()
  const interDownloadDelayMs = options.interDownloadDelayMs ?? 600

  const groups = ref<DownloadResourceGroup[]>([])
  const isOpen = ref(false)
  const downloading = ref(false)
  const identity = computed(() => JSON.stringify([sessionKey.value, toValue(options.identity)]))
  const scope = useRequestScope(identity)
  const blobTimers = new Map<string, ReturnType<typeof setTimeout>>()

  function revokeBlobs() {
    for (const [url, timer] of blobTimers) { clearTimeout(timer); URL.revokeObjectURL(url) }
    blobTimers.clear()
  }
  watch(identity, () => { groups.value = []; isOpen.value = false; downloading.value = false; revokeBlobs() }, { flush: 'sync' })
  if (getCurrentScope()) onScopeDispose(revokeBlobs)

  function open(next: DownloadResourceGroup[]) {
    scope.invalidate()
    downloading.value = false
    groups.value = next
    isOpen.value = true
  }

  function close() {
    if (downloading.value) return
    isOpen.value = false
  }

  async function download(resources: DownloadResource[]) {
    if (downloading.value || !resources.length || resources.some(resource => resource.allowed === false)) return
    if (!isAuthenticated.value) {
      void goToAuthPage('login')
      return
    }
    downloading.value = true
    const request = scope.begin(true)
    try {
      for (const resource of resources) {
        if (!request.current()) return
        if (resource.ebook) {
          const file = await fetchLiteratureExport(resource.ebook.articleId, resource.ebook.format, { apiBase, signal: request.signal })
          if (!request.current()) return
          const url = URL.createObjectURL(file.blob)
          triggerBrowserDownload(url, file.filename)
          blobTimers.set(url, setTimeout(() => { URL.revokeObjectURL(url); blobTimers.delete(url) }, 60_000))
        } else {
          const grant = await fetchDownloadUrl(resource.assetId, { apiBase, articleId: resource.articleId, signal: request.signal })
          if (!request.current()) return
          triggerBrowserDownload(grant.url)
        }
        // 顺序逐个：给浏览器时间处理"多文件下载"，也让每次都独立经过后端限流闸门。
        await delay(interDownloadDelayMs)
      }
      if (request.current()) {
        feedback.success(t('download.feedback.started'))
        isOpen.value = false
      }
    } catch (failure) {
      if (!request.current() && failure instanceof ApiError) failure.silent = true
      // 401/429 等 ApiError 已由全局 http-errors 插件 toast；保持弹窗打开便于用户重试。
    } finally {
      if (request.current()) downloading.value = false
      request.finish()
    }
  }

  return { groups, isOpen, downloading, open, close, download }
}

/**
 * 媒体预签名地址使用后端 Content-Disposition；电子书 Blob 使用响应中的文件名。
 * 不加 noreferrer：媒体网关只放行本站发起的下载，不支持 Fetch Metadata 的老浏览器只能靠 Referer 认出本站。
 */
function triggerBrowserDownload(url: string, filename?: string) {
  if (typeof document === 'undefined' || !url) return
  const anchor = document.createElement('a')
  anchor.href = url
  if (filename) anchor.download = filename
  anchor.rel = 'noopener'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
}
