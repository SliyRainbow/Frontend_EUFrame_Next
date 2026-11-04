import { ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { revealGameDownloadLink, type RevealedGameDownloadLink } from '../../features/content/api/game-download-links'
import { useAuthSession } from '../auth/useAuthSession'
import { useAuthNavigation } from '../auth/useAuthNavigation'
import { useFeedback } from '../ui/useFeedback'

/**
 * 游戏网盘链接的按需获取：点一次换一次完整地址与提取码，本页内记住，不重复计入下载限流。
 * 未登录先去登录；401 / 429 这类错误由全局请求错误处理提示。
 */
export function useGameDownloadLinks() {
  const { t } = useI18n()
  const config = useRuntimeConfig()
  const { isAuthenticated } = useAuthSession()
  const { goToAuthPage } = useAuthNavigation()
  const feedback = useFeedback()
  const revealed = ref<Record<string, RevealedGameDownloadLink>>({})
  const pendingId = ref<string | null>(null)

  async function reveal(linkId: string): Promise<void> {
    if (revealed.value[linkId] || pendingId.value) return
    if (!isAuthenticated.value) {
      void goToAuthPage('login')
      return
    }
    pendingId.value = linkId
    try {
      const link = await revealGameDownloadLink(linkId, { apiBase: config.public.apiBase as string | undefined })
      revealed.value = { ...revealed.value, [linkId]: link }
    } catch {
      // 全局错误处理已提示
    } finally {
      pendingId.value = null
    }
  }

  async function copyCode(code: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(code)
      feedback.success(t('game.detail.packages.codeCopied'))
    } catch {
      feedback.error(t('game.detail.packages.copyFailed'))
    }
  }

  return { revealed, pendingId, reveal, copyCode }
}
