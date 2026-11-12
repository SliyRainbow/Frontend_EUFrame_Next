import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import { useAuthNavigation } from '../auth/useAuthNavigation'
import { useAuthSession } from '../auth/useAuthSession'
import { useSeo } from '../ui/useSeo'
import { useRequestScope } from '../ui/useRequestScope'
import { useMessageCenter } from './useMessageCenter'
import { fetchUserProfile } from '../../features/user/api/profile'
import { formatMessageTime } from '../../utils/message-time'
import { isValidId } from '../../utils/id'

export type MessageCenterTab = 'chats' | 'system' | 'interactions'

export function useMessagesPage() {
  const { t } = useI18n()
  const route = useRoute()
  const router = useRouter()
  const config = useRuntimeConfig()
  const { isAuthenticated, currentUser, sessionKey } = useAuthSession()
  const { goToAuthPage } = useAuthNavigation()
  const center = useMessageCenter()

  useSeo({
    title: () => t('seo.messages.title'),
    robots: 'noindex,follow'
  })

  const queryValue = (key: string): string | undefined => {
    const raw = (route.query as Record<string, string | string[] | undefined>)[key]
    return Array.isArray(raw) ? raw[0] : raw
  }
  const navigation = useRequestScope(() => JSON.stringify([sessionKey.value, queryValue('with')]))
  let disposed = false
  let scrollFrame: number | null = null

  // A plain /messages navigation must start at the list. Deep links retain the requested chat.
  if (!queryValue('with') && center.activeOtherUserId.value !== null) {
    center.closeConversation()
  }

  const activeTab = ref<MessageCenterTab>('chats')
  const draft = ref('')
  const messageScroll = ref<HTMLDivElement | null>(null)
  const showChatOnMobile = ref(false)
  const sendBurst = ref(false)
  const myId = computed(() => currentUser.value?.id ?? null)
  const activeConversation = computed(() => {
    const id = center.activeOtherUserId.value
    if (id === null) return null
    return center.conversations.value.find(conversation => conversation.otherUserId === id) ?? null
  })
  const activeMessages = computed(() => center.activeMessages.value)
  const tabs: { key: MessageCenterTab; labelKey: string; icon: string }[] = [
    { key: 'chats', labelKey: 'messages.tabs.chats', icon: 'i-lucide-message-circle' },
    { key: 'system', labelKey: 'messages.tabs.system', icon: 'i-lucide-megaphone' },
    { key: 'interactions', labelKey: 'messages.tabs.interactions', icon: 'i-lucide-heart' }
  ]

  function formatTime(iso: string | null | undefined): string {
    return formatMessageTime(iso)
  }

  function scrollToBottom() {
    const element = messageScroll.value
    if (element) element.scrollTop = element.scrollHeight
  }

  function pinScrollToBottom() {
    cancelScroll()
    if (!messageScroll.value) return
    let attempts = 0
    let lastHeight = -1
    const tick = () => {
      scrollFrame = null
      const element = messageScroll.value
      if (disposed || !element) return
      element.scrollTop = element.scrollHeight
      if (element.scrollHeight === lastHeight && attempts >= 1) return
      lastHeight = element.scrollHeight
      attempts += 1
      if (attempts < 8) scrollFrame = requestAnimationFrame(tick)
    }
    scrollFrame = requestAnimationFrame(tick)
  }

  function cancelScroll() {
    if (scrollFrame !== null) cancelAnimationFrame(scrollFrame)
    scrollFrame = null
  }

  async function selectConversation(otherUserId: string) {
    const request = navigation.begin(true)
    try {
      showChatOnMobile.value = true
      await center.openConversation(otherUserId)
      if (request.current()) pinScrollToBottom()
    } finally { request.finish() }
  }

  async function consumeConversationDeepLink() {
    const request = navigation.begin(true)
    try {
      await center.ensureReady()
      if (!request.current()) return
      const otherUserId = queryValue('with')?.trim()
      if (!otherUserId || !isValidId(otherUserId) || otherUserId === myId.value) return

      let avatar: string | null = null
      let displayName = queryValue('name')
      try {
        const profile = await fetchUserProfile(otherUserId, { apiBase: config.public.apiBase, signal: request.signal })
        avatar = profile.avatar
        displayName = profile.nickname || displayName
      } catch {
        // The conversation can still open when the public profile is unavailable.
      }
      if (!request.current()) return
      center.seedConversation(otherUserId, displayName, avatar)
      activeTab.value = 'chats'
      showChatOnMobile.value = true
      await center.openConversation(otherUserId)
      if (!request.current()) return
      pinScrollToBottom()
      void router.replace({ path: '/messages' })
    } finally { request.finish() }
  }

  function backToList() {
    navigation.invalidate()
    showChatOnMobile.value = false
    center.closeConversation()
  }

  async function loadEarlierMessages() {
    const expectedSession = sessionKey.value
    const otherUserId = center.activeOtherUserId.value
    const element = messageScroll.value
    const previousHeight = element?.scrollHeight ?? 0
    const previousTop = element?.scrollTop ?? 0
    await center.loadEarlierMessages()
    await nextTick()
    if (disposed || expectedSession !== sessionKey.value || otherUserId !== center.activeOtherUserId.value) return
    if (element && element === messageScroll.value) element.scrollTop = previousTop + element.scrollHeight - previousHeight
  }

  let burstTimer: number | null = null
  function triggerSendBurst() {
    sendBurst.value = false
    const expectedSession = sessionKey.value
    void nextTick(() => {
      if (disposed || sessionKey.value !== expectedSession) return
      sendBurst.value = true
      if (burstTimer !== null) window.clearTimeout(burstTimer)
      burstTimer = window.setTimeout(() => {
        sendBurst.value = false
        burstTimer = null
      }, 260)
    })
  }

  function onSubmit(event: Event) {
    event.preventDefault()
    const text = draft.value.trim()
    if (!text) return
    try {
      center.sendMessage(text)
      draft.value = ''
      triggerSendBurst()
    } catch (error) {
      if (typeof console !== 'undefined') console.warn('[Messages] sendMessage failed', error)
    }
  }

  onBeforeUnmount(() => {
    disposed = true
    cancelScroll()
    if (burstTimer !== null) window.clearTimeout(burstTimer)
  })

  watch(sessionKey, () => {
    draft.value = ''
    showChatOnMobile.value = false
    activeTab.value = 'chats'
    sendBurst.value = false
    if (burstTimer !== null) window.clearTimeout(burstTimer)
    burstTimer = null
    cancelScroll()
  }, { flush: 'sync' })

  watch(center.activeOtherUserId, () => {
    draft.value = ''
    cancelScroll()
  }, { flush: 'sync' })

  watch(() => activeMessages.value.at(-1)?.id, async () => {
    await nextTick()
    if (!disposed) scrollToBottom()
  })

  watch(
    [sessionKey, () => queryValue('with')],
    async () => {
      // Chat history/socket state is initialized in the browser. An unawaited SSR
      // watcher must not issue private requests or resume outside the request's Nuxt context.
      if (typeof window === 'undefined') return
      if (isAuthenticated.value) await consumeConversationDeepLink()
    },
    { immediate: true }
  )

  return {
    t,
    center,
    isAuthenticated,
    goToAuthPage,
    activeTab,
    draft,
    messageScroll,
    showChatOnMobile,
    sendBurst,
    myId,
    activeConversation,
    activeMessages,
    tabs,
    formatTime,
    selectConversation,
    backToList,
    loadEarlierMessages,
    onSubmit
  }
}
