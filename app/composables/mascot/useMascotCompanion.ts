/**
 * 全站看板娘「溯光」状态编排 Composable：管理折叠偏好、工作区避让、页面木牌快捷动作与轻量问答会话。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import {
  isMascotWorkspaceExcluded,
  resolveMascotRouteContext,
  resolveMascotSign,
  resolveMascotTapDialogue
} from '../../features/mascot/model/context'
import type { ContentSummary } from '../../features/content/model/summary'
import {
  queryMascotAssistant,
  type MascotAssistantReply,
  type MascotResourceCard,
  type MascotRouteLink
} from '../../features/mascot/model/assistant'
import type { MascotGesture } from '../../features/mascot/engine/types'
import { fetchSearchResult } from '../../features/discovery/api/search'
import { useMusicPlayer } from '../music/useMusicPlayer'
import { useSiteSettings } from '../system/useSiteSettings'
import { useThemeEditor } from '../theme/useThemeEditor'
import { useImageLightbox } from '../ui/useImageLightbox'

const MASCOT_PREFS_KEY = 'euframe-mascot-prefs-v3'
const RESOURCE_LINK_PATTERN = /^\/(video|music|literature|gallery|games)\/[1-9]\d*\/?$/

interface StoredMascotPrefs {
  collapsed?: boolean
}

export interface MascotExchange {
  query: string
  answer: string
  links: MascotRouteLink[]
  resources: MascotResourceCard[]
}

export function useMascotCompanion(hooks: {
  onSpeak?: (text: string, gesture?: MascotGesture) => void
} = {}) {
  const { t, locale } = useI18n()
  const route = useRoute()
  const router = useRouter()
  const config = useRuntimeConfig()
  const siteSettings = useSiteSettings()
  const mascotName = computed(() =>
    siteSettings.site.value.mascotName?.trim() || (locale.value === 'en-US' ? 'SuGuang' : '溯光')
  )
  const siteName = computed(() => siteSettings.site.value.siteName?.trim() || 'EUFrame')
  const musicPlayer = useMusicPlayer()
  const themeEditor = useThemeEditor()
  const { lightbox } = useImageLightbox()

  // 与右下角迷你音乐播放条保持一致：默认收起在屏幕右侧边缘，按需点开并记忆用户偏好
  const collapsed = ref(true)
  const assistantOpen = ref(false)
  const assistantBusy = ref(false)
  const exchange = ref<MascotExchange | null>(null)
  const bubbleText = ref('')
  const scrollProgress = ref(0)
  const visibleResourceLinks = ref<string[]>([])
  const modalObstructed = ref(false)

  let tapCounter = 0
  let bubbleTimer: ReturnType<typeof setTimeout> | null = null
  let searchAbort: AbortController | null = null
  let domObserver: MutationObserver | null = null
  let domFrame = 0
  let scrollEl: HTMLElement | null = null

  const miniPlayerVisible = computed(() => Boolean(musicPlayer.meta.value) && musicPlayer.queue.value.length > 0)

  const workspaceHidden = computed(() => (
    isMascotWorkspaceExcluded(route.path)
    || musicPlayer.immersiveOpen.value
    || themeEditor.open.value
    || lightbox.value.open
    || modalObstructed.value
  ))

  const routeContext = computed(() => resolveMascotRouteContext(
    route.path,
    scrollProgress.value,
    visibleResourceLinks.value.length > 0
  ))

  const signState = computed(() => resolveMascotSign(routeContext.value, mascotName.value))

  function showBubble(text: string, gesture?: MascotGesture, durationMs = 4600) {
    if (!text) return
    bubbleText.value = text
    if (bubbleTimer) clearTimeout(bubbleTimer)
    bubbleTimer = setTimeout(() => {
      bubbleText.value = ''
      bubbleTimer = null
    }, durationMs)
    hooks.onSpeak?.(text, gesture)
  }

  function persistCollapsed(nextValue: boolean) {
    if (typeof localStorage === 'undefined') return
    try {
      const payload: StoredMascotPrefs = { collapsed: nextValue }
      localStorage.setItem(MASCOT_PREFS_KEY, JSON.stringify(payload))
    } catch {
      // 忽略无痕模式或存储配额限制
    }
  }

  function setCollapsed(nextValue: boolean) {
    collapsed.value = nextValue
    if (nextValue) {
      assistantOpen.value = false
      bubbleText.value = ''
    }
    persistCollapsed(nextValue)
  }

  function syncScrollAndResources() {
    if (typeof document === 'undefined') return
    const main = document.querySelector<HTMLElement>('[data-testid="app-content"]')
    if (main !== scrollEl) {
      scrollEl?.removeEventListener('scroll', updateScrollProgress)
      scrollEl = main
      scrollEl?.addEventListener('scroll', updateScrollProgress, { passive: true })
    }
    updateScrollProgress()

    if (!main) {
      visibleResourceLinks.value = []
      return
    }
    const collected = new Set<string>()
    for (const anchor of main.querySelectorAll<HTMLAnchorElement>('a[href]')) {
      const rawHref = anchor.getAttribute('href') || ''
      if (!rawHref || anchor.closest('[data-testid="comment-panel"]')) continue
      try {
        const parsed = new URL(rawHref, window.location.origin)
        if (parsed.origin === window.location.origin && RESOURCE_LINK_PATTERN.test(parsed.pathname) && parsed.pathname !== route.path) {
          collected.add(parsed.pathname)
        }
      } catch {
        // 忽略非法相对地址
      }
      if (collected.size >= 40) break
    }
    const links = [...collected]
    if (links.length !== visibleResourceLinks.value.length || links.some((link, i) => link !== visibleResourceLinks.value[i])) {
      visibleResourceLinks.value = links
    }
  }

  function updateScrollProgress() {
    if (!scrollEl) {
      scrollProgress.value = 0
      return
    }
    const maxScroll = scrollEl.scrollHeight - scrollEl.clientHeight
    scrollProgress.value = maxScroll > 120 ? Math.max(0, Math.min(1, scrollEl.scrollTop / maxScroll)) : 0
  }

  function checkModalObstruction() {
    if (typeof document === 'undefined') return
    modalObstructed.value = Boolean(
      document.fullscreenElement
      || document.querySelector('dialog[open], md-dialog[open], [role="dialog"][aria-modal="true"], [data-testid="mobile-sidebar-backdrop"], .art-fullscreen-web')
    )
    if (modalObstructed.value) assistantOpen.value = false
  }

  function scheduleDomSync() {
    if (domFrame) return
    domFrame = requestAnimationFrame(() => {
      domFrame = 0
      checkModalObstruction()
      syncScrollAndResources()
    })
  }

  function scrollMainTo(targetSelector?: string) {
    const main = document.querySelector<HTMLElement>('[data-testid="app-content"]')
    if (!main) return false
    const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!targetSelector) {
      main.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
      return true
    }
    const node = main.querySelector<HTMLElement>(targetSelector)
    if (!node) return false
    const top = Math.max(0, main.scrollTop + node.getBoundingClientRect().top - main.getBoundingClientRect().top - 20)
    main.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' })
    return true
  }

  function handleCharacterTap() {
    assistantOpen.value = false
    const text = resolveMascotTapDialogue(routeContext.value, tapCounter++, mascotName.value)
    showBubble(text, 'greet')
  }

  async function pickRandomResource(): Promise<boolean> {
    syncScrollAndResources()
    const pool = visibleResourceLinks.value
    if (pool.length > 0) {
      const picked = pool[Math.floor(Math.random() * pool.length)]!
      assistantOpen.value = false
      await router.push(picked)
      showBubble('为你从当前列表中拾起了一份作品记忆。', 'nod')
      return true
    }
    const allChannels: Array<{ path: string, key: string }> = [
      { path: '/video', key: 'video' },
      { path: '/music', key: 'music' },
      { path: '/gallery', key: 'gallery' },
      { path: '/literature', key: 'literature' },
      { path: '/games', key: 'games' }
    ]
    const enabledChannels = allChannels.filter(c => siteSettings.isModuleEnabled(c.key)).map(c => c.path)
    const fallbackChannels = enabledChannels.length > 0 ? enabledChannels : ['/']
    const nextChannel = fallbackChannels[Math.floor(Math.random() * fallbackChannels.length)]!
    assistantOpen.value = false
    await router.push(nextChannel)
    showBubble('带你来馆藏分区逛逛，看看有没有心仪的作品吧。', 'greet')
    return true
  }

  async function handleSignClick() {
    const action = signState.value.action
    if (action === 'top') {
      scrollMainTo()
      showBubble('已经回到页面顶部啦。', 'nod')
      return
    }
    if (action === 'media') {
      if (scrollMainTo('[data-testid="music-player"], [data-testid="video-player-panel"]')) {
        showBubble('播放器就在这里。', 'nod')
      }
      return
    }
    if (action === 'content') {
      if (scrollMainTo('[data-testid="game-description-surface"], [data-testid="gallery-description-surface"], [data-testid="literature-reading-surface"], [data-testid="article-rich-text"]')) {
        showBubble('作品介绍与详情就在这里。', 'nod')
      }
      return
    }
    if (action === 'random') {
      await pickRandomResource()
      return
    }
    assistantOpen.value = !assistantOpen.value
  }

  async function submitQuestion(rawQuestion: string) {
    const trimmed = rawQuestion.trim()
    if (!trimmed) return
    searchAbort?.abort()
    const controller = new AbortController()
    searchAbort = controller
    assistantBusy.value = true
    bubbleText.value = ''

    try {
      const reply: MascotAssistantReply = await queryMascotAssistant(trimmed, {
        signal: controller.signal,
        brand: {
          mascotName: siteSettings.site.value.mascotName,
          siteName: siteSettings.site.value.siteName,
          contactEmail: siteSettings.site.value.contactEmail
        },
        searchArchive: ({ keyword, type, page, size, signal }) => fetchSearchResult<ContentSummary>(
          { keyword, type, page, size },
          { apiBase: config.public.apiBase as string | undefined, signal }
        )
      })
      if (searchAbort !== controller) return
      exchange.value = {
        query: trimmed,
        answer: reply.text,
        links: reply.links,
        resources: reply.resources
      }
      hooks.onSpeak?.(reply.text, reply.gesture)
    } catch {
      // 已主动取消的查询静默忽略
    } finally {
      if (searchAbort === controller) {
        assistantBusy.value = false
        searchAbort = null
      }
    }
  }

  async function handleQuickChip(chipKey: 'random' | 'upload' | 'market' | 'feedback') {
    if (chipKey === 'random') {
      await pickRandomResource()
      return
    }
    const presets: Record<'upload' | 'market' | 'feedback', string> = {
      upload: t('mascot.chips.upload'),
      market: t('mascot.chips.market'),
      feedback: t('mascot.chips.feedback')
    }
    await submitQuestion(presets[chipKey])
  }

  async function navigateFromAssistant(to: string) {
    assistantOpen.value = false
    await router.push(to)
  }

  function clearAssistant() {
    searchAbort?.abort()
    searchAbort = null
    assistantBusy.value = false
    exchange.value = null
  }

  watch(() => route.fullPath, () => {
    assistantOpen.value = false
    if (import.meta.client) scheduleDomSync()
  }, { flush: 'post' })

  onMounted(() => {
    try {
      const raw = localStorage.getItem(MASCOT_PREFS_KEY)
      const parsed = raw ? JSON.parse(raw) as StoredMascotPrefs : null
      if (typeof parsed?.collapsed === 'boolean') {
        collapsed.value = parsed.collapsed
      }
    } catch {
      // 存储读取失败时保持默认收起态
    }

    syncScrollAndResources()
    checkModalObstruction()

    domObserver = new MutationObserver(scheduleDomSync)
    domObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['open', 'aria-modal', 'class']
    })
    document.addEventListener('fullscreenchange', checkModalObstruction)
  })

  onBeforeUnmount(() => {
    if (bubbleTimer) clearTimeout(bubbleTimer)
    searchAbort?.abort()
    domObserver?.disconnect()
    if (domFrame) cancelAnimationFrame(domFrame)
    scrollEl?.removeEventListener('scroll', updateScrollProgress)
    if (typeof document !== 'undefined') {
      document.removeEventListener('fullscreenchange', checkModalObstruction)
    }
  })

  return {
    collapsed,
    assistantOpen,
    assistantBusy,
    exchange,
    bubbleText,
    mascotName,
    siteName,
    miniPlayerVisible,
    workspaceHidden,
    signState,
    setCollapsed,
    handleCharacterTap,
    handleSignClick,
    submitQuestion,
    handleQuickChip,
    navigateFromAssistant,
    clearAssistant
  }
}
