import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import { useAuthNavigation } from '../auth/useAuthNavigation'
import { useAuthSession } from '../auth/useAuthSession'
import { useSeo } from '../ui/useSeo'
import { useRequestScope } from '../ui/useRequestScope'
import { useMessageCenter } from './useMessageCenter'
import { fetchUserProfile } from '../../features/user/api/profile'
import { formatMessageTime } from '../../utils/message-time'
import { isValidId } from '../../utils/id'
import { fetchShopContact } from '../../features/commerce/api/shop'
import type { ShopContact } from '../../features/commerce/model/shop'
import { ApiError } from '../../services/http'
import { useFeedback } from '../ui/useFeedback'

export type MessageCenterTab = 'chats' | 'system' | 'interactions'

export function useMessagesPage() {
  const { t } = useI18n()
  const route = useRoute()
  const router = useRouter()
  const config = useRuntimeConfig()
  const { isAuthenticated, currentUser, sessionKey } = useAuthSession()
  const { goToAuthPage } = useAuthNavigation()
  const center = useMessageCenter()
  const feedback = useFeedback()

  useSeo({
    title: () => t('seo.messages.title'),
    robots: 'noindex,follow'
  })

  const queryValue = (key: string): string | undefined => {
    const raw = (route.query as Record<string, string | string[] | undefined>)[key]
    return Array.isArray(raw) ? raw[0] : raw
  }
  const navigation = useRequestScope(() => JSON.stringify([sessionKey.value, queryValue('with'), queryValue('shop'), queryValue('product')]))
  let disposed = false
  let scrollFrame: number | null = null

  // A plain /messages navigation must start at the list. Deep links retain the requested chat.
  if (!queryValue('with') && !queryValue('shop') && center.activeOtherUserId.value !== null) {
    center.closeConversation()
  }

  const activeTab = ref<MessageCenterTab>('chats')
  const draft = ref('')
  const shopContact = ref<ShopContact | null>(null)
  const contactPending = ref(false)
  const contactError = ref<unknown>(null)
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
    const context = shopContact.value?.userId === otherUserId ? shopContact.value : null
    shopContact.value = context
    contactError.value = null
    contactPending.value = false
    if (!context && queryValue('shop')) await router.replace({ path: '/messages' })
    const request = navigation.begin(true)
    try {
      showChatOnMobile.value = true
      await center.openConversation(otherUserId)
      if (request.current()) {
        shopContact.value = context
        pinScrollToBottom()
      }
    } finally { request.finish() }
  }

  async function consumeConversationDeepLink() {
    const shopId = queryValue('shop')?.trim()
    contactError.value = null
    contactPending.value = false
    shopContact.value = null
    if (!shopId && !queryValue('with')) {
      await center.ensureReady()
      return
    }
    const request = navigation.begin(true)
    try {
      if (shopId) {
        contactPending.value = true
        contactError.value = null
        shopContact.value = null
        center.closeConversation()
        showChatOnMobile.value = true
        const productId = queryValue('product')?.trim() || null
        if (!isValidId(shopId) || (productId && !isValidId(productId))) throw new ApiError(400, 'Invalid shop contact')
        const contact = await fetchShopContact(shopId, productId, { apiBase: config.public.apiBase, signal: request.signal })
        if (!request.current()) return
        if (contact.userId === myId.value) {
          showChatOnMobile.value = false
          contactPending.value = false
          await router.replace({ path: '/messages' })
          return
        }
        await center.ensureReady()
        if (!request.current()) return
        center.seedConversation(contact.userId, contact.displayName, contact.avatarUrl)
        activeTab.value = 'chats'
        await center.openConversation(contact.userId)
        if (!request.current()) return
        shopContact.value = contact
        pinScrollToBottom()
        return
      }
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
    } catch (reason) {
      if (reason instanceof ApiError) reason.silent = true
      if (request.current()) contactError.value = reason
    } finally {
      if (request.current()) contactPending.value = false
      request.finish()
    }
  }

  function insertShopProduct() {
    const product = shopContact.value?.product
    if (!product || shopContact.value?.userId !== center.activeOtherUserId.value) return
    const url = new URL(`/market/${product.id}`, config.public.siteUrl || window.location.origin).href
    const inquiry = t('pages.market.shop.inquiry', { title: product.title, url })
    const next = [draft.value.trim(), inquiry].filter(Boolean).join(' ')
    if (next.length > 2000) {
      feedback.warning(t('pages.market.shop.draftTooLong'))
      return
    }
    draft.value = next
  }

  function backToList() {
    navigation.invalidate()
    showChatOnMobile.value = false
    center.closeConversation()
    shopContact.value = null
    contactError.value = null
    contactPending.value = false
    if (queryValue('shop')) void router.replace({ path: '/messages' })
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
    if (!center.connected.value || !text) return
    try {
      center.sendMessage(text)
      draft.value = ''
      triggerSendBurst()
    } catch (error) {
      if (typeof console !== 'undefined') console.warn('[Messages] sendMessage failed', error)
    }
  }

  const onVisibility = () => { void center.reconcileVisibleConversation() }
  onMounted(() => document.addEventListener('visibilitychange', onVisibility))
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onVisibility)
    center.closeConversation()
    disposed = true
    cancelScroll()
    if (burstTimer !== null) window.clearTimeout(burstTimer)
  })

  watch(sessionKey, () => {
    shopContact.value = null
    contactError.value = null
    contactPending.value = false
    draft.value = ''
    showChatOnMobile.value = false
    activeTab.value = 'chats'
    sendBurst.value = false
    if (burstTimer !== null) window.clearTimeout(burstTimer)
    burstTimer = null
    cancelScroll()
  }, { flush: 'sync' })

  watch(center.activeOtherUserId, () => {
    shopContact.value = null
    draft.value = ''
    cancelScroll()
  }, { flush: 'sync' })

  watch(() => activeMessages.value.at(-1)?.id, async () => {
    await nextTick()
    if (!disposed) scrollToBottom()
  })

  watch(
    [sessionKey, () => queryValue('with'), () => queryValue('shop'), () => queryValue('product')],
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
    shopContact,
    contactPending,
    contactError,
    retryContact: consumeConversationDeepLink,
    insertShopProduct,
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
