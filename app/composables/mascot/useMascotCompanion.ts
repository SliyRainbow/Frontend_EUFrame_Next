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
import { prefersReducedMotion } from '../ui/useReducedMotion'

const MASCOT_PREFS_KEY = 'euframe-mascot-prefs-v3'
const RESOURCE_LINK_PATTERN = /^\/(video|music|literature|gallery|games)\/[1-9]\d*\/?$/
const MODAL_OBSTRUCTION_SELECTOR = 'dialog[open], md-dialog[open], [role="dialog"][aria-modal="true"], [data-testid="mobile-sidebar-backdrop"], .art-fullscreen-web'
const MODAL_MUTATION_NODE_SELECTOR = 'dialog, md-dialog, [role="dialog"], [data-testid="mobile-sidebar-backdrop"], .art-fullscreen-web'
const VIDEO_PLAYER_SELECTOR = '.art-video-player'

function nodeMatchesSelector(node: Node, selector: string): boolean {
  if (!(node instanceof Element)) return false
  return node.matches(selector) || (node.childElementCount > 0 && Boolean(node.querySelector(selector)))
}

function inspectModalMutations(records: MutationRecord[]): { checkModal: boolean, syncVideoPlayer: boolean } {
  let checkModal = false
  let syncVideoPlayer = false

  for (const record of records) {
    if (record.type === 'attributes') {
      if (record.target instanceof Element) {
        if (record.attributeName === 'open' && record.target.matches('dialog, md-dialog')) {
          checkModal = true
        } else if (record.attributeName === 'aria-modal' && record.target.matches('[role="dialog"]')) {
          checkModal = true
        }
      }
    } else if (record.type === 'childList') {
      for (const node of record.addedNodes) {
        if (!syncVideoPlayer && nodeMatchesSelector(node, VIDEO_PLAYER_SELECTOR)) {
          syncVideoPlayer = true
          checkModal = true
        } else if (!checkModal && nodeMatchesSelector(node, MODAL_MUTATION_NODE_SELECTOR)) {
          checkModal = true
        }
      }
      for (const node of record.removedNodes) {
        if (!syncVideoPlayer && nodeMatchesSelector(node, VIDEO_PLAYER_SELECTOR)) {
          syncVideoPlayer = true
          checkModal = true
        } else if (!checkModal && nodeMatchesSelector(node, MODAL_MUTATION_NODE_SELECTOR)) {
          checkModal = true
        }
      }
    }
    if (checkModal && syncVideoPlayer) break
  }

  return { checkModal, syncVideoPlayer }
}

function routeSupportsResourceSign(pathname: string): boolean {
  const { pageType } = resolveMascotRouteContext(pathname)
  return pageType === 'home' || pageType === 'archive' || pageType === 'search'
}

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
  const hasVisibleResources = ref(false)
  const modalObstructed = ref(false)

  let tapCounter = 0
  let bubbleTimer: ReturnType<typeof setTimeout> | null = null
  let searchAbort: AbortController | null = null
  let modalObserver: MutationObserver | null = null
  let videoPlayerObserver: MutationObserver | null = null
  let contentObserver: MutationObserver | null = null
  const observedVideoPlayers = new Set<Element>()
  let observedContentEl: HTMLElement | null = null
  let modalFrame = 0
  let resourceFrame = 0
  let scrollFrame = 0
  let scrollEl: HTMLElement | null = null
  let isMounted = false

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
    hasVisibleResources.value
  ))

  const signState = computed(() => resolveMascotSign(routeContext.value, mascotName.value, locale.value))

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
      detachExpandedObservers()
    } else if (isMounted) {
      syncExpandedState()
    }
    persistCollapsed(nextValue)
  }

  function resolveResourcePathname(anchor: HTMLAnchorElement): string | null {
    const rawHref = anchor.getAttribute('href') || ''
    if (!rawHref || anchor.closest('[data-testid="comment-panel"]')) return null
    try {
      const parsed = new URL(rawHref, window.location.origin)
      if (parsed.origin === window.location.origin && RESOURCE_LINK_PATTERN.test(parsed.pathname) && parsed.pathname !== route.path) {
        return parsed.pathname
      }
    } catch {
      // 忽略非法相对地址
    }
    return null
  }

  function hasMatchingResourceLink(main: HTMLElement | null): boolean {
    if (!main) return false
    for (const anchor of main.querySelectorAll<HTMLAnchorElement>('a[href]')) {
      if (resolveResourcePathname(anchor)) return true
    }
    return false
  }

  function collectVisibleResourceLinks(): string[] {
    if (typeof document === 'undefined') return []
    const main = document.querySelector<HTMLElement>('[data-testid="app-content"]')
    if (!main) return []
    const collected = new Set<string>()
    for (const anchor of main.querySelectorAll<HTMLAnchorElement>('a[href]')) {
      const pathname = resolveResourcePathname(anchor)
      if (pathname) collected.add(pathname)
      if (collected.size >= 40) break
    }
    return [...collected]
  }

  function cancelScheduledScrollUpdate() {
    if (scrollFrame) {
      cancelAnimationFrame(scrollFrame)
      scrollFrame = 0
    }
  }

  function detachScrollListener() {
    cancelScheduledScrollUpdate()
    scrollEl?.removeEventListener('scroll', scheduleScrollUpdate)
    scrollEl = null
  }

  function disconnectContentObserver() {
    contentObserver?.disconnect()
    observedContentEl = null
    if (resourceFrame) {
      cancelAnimationFrame(resourceFrame)
      resourceFrame = 0
    }
  }

  function detachExpandedObservers() {
    detachScrollListener()
    disconnectContentObserver()
  }

  function bindScrollListener(main: HTMLElement | null) {
    if (collapsed.value) {
      detachScrollListener()
      return
    }
    if (main !== scrollEl) {
      cancelScheduledScrollUpdate()
      scrollEl?.removeEventListener('scroll', scheduleScrollUpdate)
      scrollEl = main
      scrollEl?.addEventListener('scroll', scheduleScrollUpdate, { passive: true })
    }
    updateScrollProgress()
  }

  function syncVisibleResources(main: HTMLElement | null) {
    if (collapsed.value || !routeSupportsResourceSign(route.path)) {
      hasVisibleResources.value = false
      return
    }
    hasVisibleResources.value = hasMatchingResourceLink(main)
  }

  function syncContentObserver(main: HTMLElement | null) {
    if (collapsed.value || !main || !routeSupportsResourceSign(route.path)) {
      disconnectContentObserver()
      return
    }
    if (observedContentEl === main) return
    contentObserver?.disconnect()
    if (!contentObserver) {
      contentObserver = new MutationObserver(scheduleResourceSync)
    }
    contentObserver.observe(main, {
      childList: true,
      subtree: true
    })
    observedContentEl = main
  }

  function syncExpandedState() {
    if (typeof document === 'undefined' || collapsed.value) {
      detachExpandedObservers()
      return
    }
    const main = document.querySelector<HTMLElement>('[data-testid="app-content"]')
    bindScrollListener(main)
    syncVisibleResources(main)
    syncContentObserver(main)
  }

  function updateScrollProgress() {
    let nextProgress = 0
    if (!collapsed.value && scrollEl) {
      const maxScroll = scrollEl.scrollHeight - scrollEl.clientHeight
      if (maxScroll > 120) {
        const clamped = Math.max(0, Math.min(1, scrollEl.scrollTop / maxScroll))
        nextProgress = Math.round(clamped * 100) / 100
      }
    }
    if (scrollProgress.value !== nextProgress) {
      scrollProgress.value = nextProgress
    }
  }

  function scheduleScrollUpdate() {
    if (collapsed.value || scrollFrame) return
    let ranSynchronously = false
    const frameId = requestAnimationFrame(() => {
      ranSynchronously = true
      scrollFrame = 0
      updateScrollProgress()
    })
    if (!ranSynchronously) {
      scrollFrame = frameId
    }
  }

  function checkModalObstruction() {
    if (typeof document === 'undefined') return
    modalObstructed.value = Boolean(
      document.fullscreenElement
      || document.querySelector(MODAL_OBSTRUCTION_SELECTOR)
    )
    if (modalObstructed.value) assistantOpen.value = false
  }

  function scheduleModalCheck() {
    if (modalFrame) return
    let ranSynchronously = false
    const frameId = requestAnimationFrame(() => {
      ranSynchronously = true
      modalFrame = 0
      checkModalObstruction()
    })
    if (!ranSynchronously) {
      modalFrame = frameId
    }
  }

  function scheduleResourceSync() {
    if (collapsed.value || resourceFrame) return
    let ranSynchronously = false
    const frameId = requestAnimationFrame(() => {
      ranSynchronously = true
      resourceFrame = 0
      if (collapsed.value || typeof document === 'undefined') return
      const main = document.querySelector<HTMLElement>('[data-testid="app-content"]')
      bindScrollListener(main)
      syncVisibleResources(main)
    })
    if (!ranSynchronously) {
      resourceFrame = frameId
    }
  }

  function disconnectVideoPlayerObserver() {
    videoPlayerObserver?.disconnect()
    observedVideoPlayers.clear()
  }

  function syncVideoPlayerObserver() {
    if (typeof document === 'undefined' || !isMounted) return
    const players = Array.from(document.querySelectorAll<HTMLElement>(VIDEO_PLAYER_SELECTOR))
    if (players.length === 0) {
      disconnectVideoPlayerObserver()
      return
    }
    const unchanged = players.length === observedVideoPlayers.size
      && players.every(player => observedVideoPlayers.has(player))
    if (unchanged) return

    disconnectVideoPlayerObserver()
    if (!videoPlayerObserver) {
      videoPlayerObserver = new MutationObserver((records) => {
        if (records.some(record => record.type === 'attributes' && record.attributeName === 'class')) {
          scheduleModalCheck()
        }
      })
    }
    for (const player of players) {
      videoPlayerObserver.observe(player, {
        attributes: true,
        attributeFilter: ['class']
      })
      observedVideoPlayers.add(player)
    }
  }

  function scrollMainTo(targetSelector?: string) {
    const main = document.querySelector<HTMLElement>('[data-testid="app-content"]')
    if (!main) return false
    const reduced = prefersReducedMotion()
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
    const text = resolveMascotTapDialogue(routeContext.value, tapCounter++, mascotName.value, locale.value)
    showBubble(text, 'greet')
  }

  async function pickRandomResource(): Promise<boolean> {
    const pool = collectVisibleResourceLinks()
    hasVisibleResources.value = !collapsed.value && routeSupportsResourceSign(route.path) && pool.length > 0
    if (pool.length > 0) {
      const picked = pool[Math.floor(Math.random() * pool.length)]!
      assistantOpen.value = false
      await router.push(picked)
      showBubble(t('mascot.bubbles.pickedFromList'), 'nod')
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
    showBubble(t('mascot.bubbles.browsingArchive'), 'greet')
    return true
  }

  async function handleSignClick() {
    const action = signState.value.action
    if (action === 'top') {
      scrollMainTo()
      showBubble(t('mascot.bubbles.backToTop'), 'nod')
      return
    }
    if (action === 'media') {
      if (scrollMainTo('[data-testid="music-player"], [data-testid="video-player-panel"]')) {
        showBubble(t('mascot.bubbles.playerHere'), 'nod')
      }
      return
    }
    if (action === 'content') {
      if (scrollMainTo('[data-testid="game-description-surface"], [data-testid="gallery-description-surface"], [data-testid="literature-reading-surface"], [data-testid="article-rich-text"]')) {
        showBubble(t('mascot.bubbles.detailsHere'), 'nod')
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
        locale: locale.value,
        brand: {
          mascotName: mascotName.value,
          siteName: siteSettings.site.value.siteName,
          contactEmail: siteSettings.site.value.contactEmail,
          locale: locale.value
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
    if (typeof document === 'undefined' || !isMounted) return
    disconnectVideoPlayerObserver()
    disconnectContentObserver()
    syncVideoPlayerObserver()
    scheduleModalCheck()
    if (!collapsed.value) {
      syncExpandedState()
    } else {
      hasVisibleResources.value = false
    }
  }, { flush: 'post' })

  onMounted(() => {
    isMounted = true
    try {
      const raw = localStorage.getItem(MASCOT_PREFS_KEY)
      const parsed = raw ? JSON.parse(raw) as StoredMascotPrefs : null
      if (typeof parsed?.collapsed === 'boolean') {
        collapsed.value = parsed.collapsed
      }
    } catch {
      // 存储读取失败时保持默认收起态
    }

    checkModalObstruction()
    syncVideoPlayerObserver()
    if (!collapsed.value) {
      syncExpandedState()
    }

    modalObserver = new MutationObserver((records) => {
      const { checkModal, syncVideoPlayer } = inspectModalMutations(records)
      if (syncVideoPlayer) syncVideoPlayerObserver()
      if (checkModal) scheduleModalCheck()
    })
    modalObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['open', 'aria-modal']
    })
    document.addEventListener('fullscreenchange', checkModalObstruction)
  })

  onBeforeUnmount(() => {
    isMounted = false
    if (bubbleTimer) clearTimeout(bubbleTimer)
    searchAbort?.abort()
    modalObserver?.disconnect()
    modalObserver = null
    disconnectVideoPlayerObserver()
    videoPlayerObserver = null
    detachExpandedObservers()
    contentObserver = null
    if (modalFrame) {
      cancelAnimationFrame(modalFrame)
      modalFrame = 0
    }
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
