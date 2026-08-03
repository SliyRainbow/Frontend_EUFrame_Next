import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import { useAuthNavigation } from '../auth/useAuthNavigation'
import { useAuthSession } from '../auth/useAuthSession'
import { useSeo } from '../ui/useSeo'
import { useMessageCenter } from './useMessageCenter'
import { fetchUserProfile } from '../../services/user/profile'

export type MessageCenterTab = 'chats' | 'system' | 'interactions'

export function useMessagesPage() {
  const { t } = useI18n()
  const route = useRoute()
  const router = useRouter()
  const { isAuthenticated, currentUser } = useAuthSession()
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

  // A plain /messages navigation must start at the list. Deep links retain the requested chat.
  if (!queryValue('with') && center.activeOtherUserId.value !== null) {
    center.closeConversation()
  }

  const activeTab = ref<MessageCenterTab>('chats')
  const draft = ref('')
  const messageScroll = ref<HTMLDivElement | null>(null)
  const showChatOnMobile = ref(false)
  const sendBurst = ref(false)
  const myId = computed(() => Number(currentUser.value?.id ?? 0))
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
    if (!iso) return ''
    const timestamp = Date.parse(iso)
    if (!Number.isFinite(timestamp)) return ''
    const date = new Date(timestamp)
    const now = new Date()
    if (date.toDateString() === now.toDateString()) {
      return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
    }
    return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  }

  function scrollToBottom() {
    const element = messageScroll.value
    if (element) element.scrollTop = element.scrollHeight
  }

  function pinScrollToBottom() {
    if (!messageScroll.value) return
    let attempts = 0
    let lastHeight = -1
    const tick = () => {
      const element = messageScroll.value
      if (!element) return
      element.scrollTop = element.scrollHeight
      if (element.scrollHeight === lastHeight && attempts >= 1) return
      lastHeight = element.scrollHeight
      attempts += 1
      if (attempts < 8) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }

  async function selectConversation(otherUserId: number) {
    showChatOnMobile.value = true
    await center.openConversation(otherUserId)
    pinScrollToBottom()
  }

  async function consumeConversationDeepLink() {
    const value = queryValue('with')
    if (!value) return
    const otherUserId = Number(value)
    if (!Number.isFinite(otherUserId) || otherUserId <= 0 || otherUserId === myId.value) return

    let avatar: string | null = null
    let displayName = queryValue('name')
    try {
      const profile = await fetchUserProfile(otherUserId, { apiBase: useRuntimeConfig().public.apiBase })
      avatar = profile.avatar
      displayName = profile.nickname || displayName
    } catch {
      // A deep link must still open when the public profile request is unavailable.
    }
    center.seedConversation(otherUserId, displayName, avatar)
    activeTab.value = 'chats'
    await selectConversation(otherUserId)
    void router.replace({ path: '/messages' })
  }

  function backToList() {
    showChatOnMobile.value = false
    center.closeConversation()
  }

  let burstTimer: number | null = null
  function triggerSendBurst() {
    sendBurst.value = false
    void nextTick(() => {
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
    if (burstTimer !== null) window.clearTimeout(burstTimer)
  })

  watch(activeMessages, async () => {
    await nextTick()
    scrollToBottom()
  })

  watch(
    center.initializedUserId,
    async (initializedUserId) => {
      if (!initializedUserId && isAuthenticated.value) await center.ensureReady()
      if (center.initializedUserId.value) await consumeConversationDeepLink()
    },
    { immediate: true }
  )

  watch(
    () => queryValue('with'),
    async (next) => {
      if (!next || !isAuthenticated.value) return
      await center.ensureReady()
      await consumeConversationDeepLink()
    }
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
    onSubmit
  }
}
