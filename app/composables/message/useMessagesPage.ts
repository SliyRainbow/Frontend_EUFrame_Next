import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import { useAuthDialog } from '../auth/useAuthDialog'
import { useAuthSession } from '../auth/useAuthSession'
import { useSeo } from '../ui/useSeo'
import { useRequestScope } from '../ui/useRequestScope'
import { useMessageCenter } from './useMessageCenter'
import {
  getMessageRecallDeadlineMs,
  MESSAGE_RECALL_WINDOW_MS,
  type ChatMessageDTO,
  type ConversationDTO
} from '../../features/message/api/messages'
import { fetchUserProfile } from '../../features/user/api/profile'
import { formatMessageTime } from '../../utils/messageTime'
import { resolveErrorMessage } from '../../utils/errorMessage'
import { isValidId } from '../../utils/id'
import { fetchShopContact } from '../../features/commerce/api/shop'
import type { ShopContact } from '../../features/commerce/model/shop'
import { ApiError } from '../../services/http'
import { useFeedback } from '../ui/useFeedback'

export type MessageCenterTab = 'chats' | 'system' | 'interactions'

const MAX_RECALL_TIMER_DELAY_MS = MESSAGE_RECALL_WINDOW_MS + 1_000

export function useMessagesPage() {
  const { t } = useI18n()
  const route = useRoute()
  const router = useRouter()
  const config = useRuntimeConfig()
  const { isAuthenticated, currentUser, sessionKey } = useAuthSession()
  const { openAuthDialog } = useAuthDialog()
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
  const navigation = useRequestScope(() => JSON.stringify([sessionKey.value, queryValue('with'), queryValue('shop'), queryValue('product'), queryValue('order')]))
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
  const pendingMediaAssetId = ref<string | null>(null)
  const imageUploading = ref(false)
  const nowMs = ref(Date.now())
  const isMounted = ref(false)
  const isDocumentVisible = ref(typeof document === 'undefined' ? true : document.visibilityState !== 'hidden')
  const recallingIds = ref<Record<string, boolean>>({})
  const hideTarget = ref<ConversationDTO | null>(null)
  const hideSubmitting = ref(false)
  const myId = computed(() => currentUser.value?.id ?? null)
  const activeConversation = computed(() => {
    const id = center.activeOtherUserId.value
    if (id === null) return null
    return center.conversations.value.find(conversation => conversation.otherUserId === id) ?? null
  })
  const activeMessages = computed(() => center.activeMessages.value)
  const recallDeadlines = computed(() => {
    const currentUserId = myId.value
    if (!currentUserId) return [] as Array<{ id: string, deadlineMs: number }>
    const entries: Array<{ id: string, deadlineMs: number }> = []
    for (const msg of activeMessages.value) {
      const deadlineMs = getMessageRecallDeadlineMs(msg, currentUserId)
      if (deadlineMs !== null) entries.push({ id: msg.id, deadlineMs })
    }
    return entries
  })
  const recallWindow = computed(() => {
    const currentNow = nowMs.value
    const ids = new Set<string>()
    let nextExpiryMs: number | null = null
    for (const entry of recallDeadlines.value) {
      if (currentNow <= entry.deadlineMs) {
        ids.add(entry.id)
        if (nextExpiryMs === null || entry.deadlineMs < nextExpiryMs) {
          nextExpiryMs = entry.deadlineMs
        }
      }
    }
    return { ids, nextExpiryMs }
  })
  const recallableIds = computed(() => recallWindow.value.ids)
  const nextRecallExpiryMs = computed(() => recallWindow.value.nextExpiryMs)
  const canSend = computed(() =>
    center.connected.value
    && !imageUploading.value
    && (draft.value.trim().length > 0 || Boolean(pendingMediaAssetId.value))
  )
  const tabs: { key: MessageCenterTab, labelKey: string, icon: string }[] = [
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
      const switchingAccount = Boolean(center.initializedUserId?.value && center.initializedUserId.value !== myId.value)
      if (shopId) {
        contactPending.value = true
        contactError.value = null
        shopContact.value = null
        center.closeConversation()
        showChatOnMobile.value = true
        const productId = queryValue('product')?.trim() || null
        const orderId = queryValue('order')?.trim() || null
        if (!isValidId(shopId) || (productId && !isValidId(productId)) || (orderId && !isValidId(orderId))) throw new ApiError(400, 'Invalid shop contact')
        const readyPromise = center.ensureReady()
        if (!switchingAccount) void readyPromise
        const contact = await fetchShopContact(shopId, productId, {
          apiBase: config.public.apiBase,
          signal: request.signal,
          ...(orderId ? { orderId } : {})
        })
        if (!request.current()) return
        if (contact.userId === myId.value) {
          showChatOnMobile.value = false
          contactPending.value = false
          await router.replace({ path: '/messages' })
          return
        }
        if (switchingAccount) {
          await readyPromise
          if (!request.current()) return
        }
        center.seedConversation(contact.userId, contact.displayName, contact.avatarUrl)
        activeTab.value = 'chats'
        await center.openConversation(contact.userId)
        if (!request.current()) return
        shopContact.value = contact
        pinScrollToBottom()
        return
      }
      const otherUserId = queryValue('with')?.trim()
      if (!otherUserId || !isValidId(otherUserId) || otherUserId === myId.value) {
        await center.ensureReady()
        return
      }

      const readyPromise = center.ensureReady()
      if (switchingAccount) {
        await readyPromise
        if (!request.current()) return
      } else {
        void readyPromise
      }

      const initialDisplayName = queryValue('name')
      const profilePromise = fetchUserProfile(otherUserId, { apiBase: config.public.apiBase, signal: request.signal })
        .then((profile) => {
          if (!request.current()) return
          if (profile.nickname || profile.avatar) {
            center.seedConversation(otherUserId, profile.nickname || initialDisplayName, profile.avatar, { replacePlaceholder: true })
          }
        })
        .catch(() => {
          // The conversation can still open when the public profile is unavailable.
        })

      center.seedConversation(otherUserId, initialDisplayName, null)
      activeTab.value = 'chats'
      showChatOnMobile.value = true
      await center.openConversation(otherUserId)
      if (request.current()) {
        pinScrollToBottom()
      }
      await profilePromise
      if (!request.current()) return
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

  function insertShopOrder() {
    const order = shopContact.value?.order
    if (!order || shopContact.value?.userId !== center.activeOtherUserId.value) return
    const status = t(`pages.orders.status.${order.status.toLowerCase()}`)
    const summaryTitle = order.summaryTitle?.trim()
    const inquiry = summaryTitle
      ? t('shopContact.orderInquiryWithTitle', { orderNo: order.orderNo, title: summaryTitle, status })
      : t('shopContact.orderInquiry', { orderNo: order.orderNo, status })
    const next = [draft.value.trim(), inquiry].filter(Boolean).join(' ')
    if (next.length > 2000) {
      feedback.warning(t('shopContact.orderDraftTooLong'))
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

  function isRecallable(msg: ChatMessageDTO): boolean {
    return recallableIds.value.has(msg.id)
  }

  async function onRecallMessage(msg: ChatMessageDTO) {
    nowMs.value = Date.now()
    if (recallingIds.value[msg.id] || !isRecallable(msg)) return
    recallingIds.value = { ...recallingIds.value, [msg.id]: true }
    try {
      await center.recallMessage(msg.id)
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
      feedback.error(resolveErrorMessage(error, t, 'messages.recallFailed'))
    } finally {
      const next = { ...recallingIds.value }
      delete next[msg.id]
      recallingIds.value = next
    }
  }

  function requestHideConversation(conv: ConversationDTO) {
    hideTarget.value = conv
  }

  function cancelHideConversation() {
    if (!hideSubmitting.value) hideTarget.value = null
  }

  async function confirmHideConversation() {
    const target = hideTarget.value
    if (!target || hideSubmitting.value) return
    const wasActive = center.activeOtherUserId.value === target.otherUserId
    hideSubmitting.value = true
    try {
      await center.hideConversation(target.otherUserId)
      hideTarget.value = null
      if (wasActive) {
        showChatOnMobile.value = false
        shopContact.value = null
        contactError.value = null
        contactPending.value = false
      }
      feedback.success(t('messages.hideConversationSuccess'))
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
      feedback.error(resolveErrorMessage(error, t, 'messages.hideConversationFailed'))
    } finally {
      hideSubmitting.value = false
    }
  }

  function onSubmit(event: Event) {
    event.preventDefault()
    const text = draft.value.trim()
    const mediaAssetId = pendingMediaAssetId.value
    if (!canSend.value) return
    try {
      center.sendMessage(text, mediaAssetId ? { mediaAssetId } : undefined)
      draft.value = ''
      pendingMediaAssetId.value = null
      triggerSendBurst()
    } catch (error) {
      if (typeof console !== 'undefined') console.warn('[Messages] sendMessage failed', error)
    }
  }

  let recallExpiryTimer: ReturnType<typeof setTimeout> | null = null
  let scheduledRecallExpiryMs: number | null = null

  function clearRecallExpiryTimer() {
    if (recallExpiryTimer !== null) {
      clearTimeout(recallExpiryTimer)
      recallExpiryTimer = null
    }
    scheduledRecallExpiryMs = null
  }

  function scheduleRecallExpiryTimer() {
    if (
      disposed
      || !isMounted.value
      || !isAuthenticated.value
      || activeTab.value !== 'chats'
      || activeConversation.value === null
      || !isDocumentVisible.value
    ) {
      clearRecallExpiryTimer()
      return
    }
    const targetExpiryMs = nextRecallExpiryMs.value
    if (targetExpiryMs === null) {
      clearRecallExpiryTimer()
      return
    }
    if (recallExpiryTimer !== null && scheduledRecallExpiryMs === targetExpiryMs) return
    clearRecallExpiryTimer()
    const delayMs = Math.min(Math.max(0, targetExpiryMs - Date.now()) + 1, MAX_RECALL_TIMER_DELAY_MS)
    scheduledRecallExpiryMs = targetExpiryMs
    recallExpiryTimer = setTimeout(() => {
      recallExpiryTimer = null
      scheduledRecallExpiryMs = null
      nowMs.value = Date.now()
      scheduleRecallExpiryTimer()
    }, delayMs)
  }

  const onVisibility = () => {
    const visible = typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'
    isDocumentVisible.value = visible
    if (visible) nowMs.value = Date.now()
    void center.reconcileVisibleConversation()
  }
  onMounted(() => {
    isDocumentVisible.value = typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'
    if (isDocumentVisible.value) nowMs.value = Date.now()
    document.addEventListener('visibilitychange', onVisibility)
    isMounted.value = true
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onVisibility)
    isMounted.value = false
    clearRecallExpiryTimer()
    pendingMediaAssetId.value = null
    center.closeConversation()
    disposed = true
    cancelScroll()
    if (burstTimer !== null) window.clearTimeout(burstTimer)
  })

  watch(activeTab, (tab) => {
    if (tab === 'chats') nowMs.value = Date.now()
  })

  watch(activeConversation, (conversation) => {
    if (conversation !== null) nowMs.value = Date.now()
  })

  watch(recallDeadlines, () => {
    if (isMounted.value && activeTab.value === 'chats' && activeConversation.value !== null && isDocumentVisible.value) {
      nowMs.value = Date.now()
    }
  })

  watch(
    [isMounted, isAuthenticated, activeTab, activeConversation, isDocumentVisible, nextRecallExpiryMs],
    () => {
      scheduleRecallExpiryTimer()
    }
  )

  watch(sessionKey, () => {
    shopContact.value = null
    contactError.value = null
    contactPending.value = false
    draft.value = ''
    pendingMediaAssetId.value = null
    hideTarget.value = null
    recallingIds.value = {}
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
    pendingMediaAssetId.value = null
    cancelScroll()
  }, { flush: 'sync' })

  watch(() => activeMessages.value.at(-1)?.id, async () => {
    await nextTick()
    if (!disposed) scrollToBottom()
  })

  watch(
    [sessionKey, () => queryValue('with'), () => queryValue('shop'), () => queryValue('product'), () => queryValue('order')],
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
    openAuthDialog,
    activeTab,
    draft,
    shopContact,
    contactPending,
    contactError,
    retryContact: consumeConversationDeepLink,
    insertShopProduct,
    insertShopOrder,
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
    pendingMediaAssetId,
    imageUploading,
    canSend,
    recallingIds,
    isRecallable,
    onRecallMessage,
    hideTarget,
    hideSubmitting,
    requestHideConversation,
    cancelHideConversation,
    confirmHideConversation,
    onSubmit
  }
}
