<script setup lang="ts">
import EmptyState from '../components/ui/EmptyState.vue'
import LoadErrorState from '../components/ui/LoadErrorState.vue'
import ConfirmDialog from '../components/ui/ConfirmDialog.vue'
import ShopConversationContext from '../components/commerce/ShopConversationContext.vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { navigateTo, useRuntimeConfig } from '#imports'
import PageHeader from '../components/ui/PageHeader.vue'
import SmileyPicker from '../components/shared/SmileyPicker.vue'
import SmileyText from '../components/shared/SmileyText.vue'
import { useMessagesPage } from '../composables/message/useMessagesPage'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useNotifications } from '../composables/message/useNotifications'
import { useFeedback } from '../composables/ui/useFeedback'
import { useImageLightbox } from '../composables/ui/useImageLightbox'
import { useMediaUpload } from '../composables/media/useMediaUpload'
import { DM_IMAGE_ALLOWED_MIME_TYPES, DM_IMAGE_MAX_BYTES, type ChatMessageDTO } from '../features/message/api/messages'
import { blockUser, fetchBlockStatus, unblockUser } from '../features/user/api/userBlocks'
import { resolveErrorMessage } from '../utils/errorMessage'
import { mediaAssetContentUrl } from '../utils/mediaAssetUrl'
import { safeImageUrl } from '../utils/safeUrl'
import { notificationDestination } from '../features/message/presentation/notificationDestination'
import { commerceNotificationDetails } from '../features/message/presentation/notificationDetails'
import { collapseSmilies } from '../utils/smilies'
import type {
  NotificationInteractionSubCategory,
  NotificationItem,
  NotificationStreamCategory
} from '../features/message/api/notifications'

const DM_IMAGE_ACCEPT = DM_IMAGE_ALLOWED_MIME_TYPES.join(',')
const DM_IMAGE_ALLOWED_MIME_SET = new Set<string>(DM_IMAGE_ALLOWED_MIME_TYPES)
const DM_IMAGE_MAX_MB = Math.round(DM_IMAGE_MAX_BYTES / (1024 * 1024))

const {
  t,
  center,
  isAuthenticated,
  openAuthDialog,
  activeTab,
  draft,
  shopContact,
  contactPending,
  contactError,
  retryContact,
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
} = useMessagesPage()

// 登录态进入消息中心即预热通知列表，确保顶部标签角标与"系统/互动"双视图即时就绪
const notifications = useNotifications()
const feedback = useFeedback()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const { sessionKey, bootRefreshPending } = useAuthSession()

const { openImageLightbox } = useImageLightbox()
const uploader = useMediaUpload({ storage: null })
const imageInput = ref<HTMLInputElement | null>(null)
const pendingImageObjectUrl = ref<string | null>(null)
const brokenMediaIds = ref<Record<string, boolean>>({})
let unmounted = false

const activeUploadTask = computed(() =>
  uploader.tasks.value.find(task => ['initializing', 'uploading', 'completing'].includes(task.status)) ?? null
)
const imageUploadProgress = computed(() => Math.round(activeUploadTask.value?.progress ?? 0))
const pendingImagePreviewSrc = computed(() => {
  if (pendingImageObjectUrl.value) return pendingImageObjectUrl.value
  if (pendingMediaAssetId.value) return mediaAssetContentUrl(pendingMediaAssetId.value)
  return null
})

watch(() => uploader.activeCount.value > 0, (uploading) => {
  imageUploading.value = uploading
}, { immediate: true })

function revokePendingObjectUrl() {
  if (pendingImageObjectUrl.value && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(pendingImageObjectUrl.value)
  }
  pendingImageObjectUrl.value = null
}

function clearPendingImage() {
  for (const item of uploader.tasks.value) {
    uploader.removeTask(item.task)
  }
  pendingMediaAssetId.value = null
  revokePendingObjectUrl()
}

watch(pendingMediaAssetId, (next) => {
  if (!next && !imageUploading.value) revokePendingObjectUrl()
})

watch([sessionKey, () => center.activeOtherUserId.value], () => {
  clearPendingImage()
}, { flush: 'sync' })

onBeforeUnmount(() => {
  unmounted = true
  clearPendingImage()
})

async function selectImageFile(file: File) {
  const normalizedMime = file.type.trim().toLowerCase()
  if (!DM_IMAGE_ALLOWED_MIME_SET.has(normalizedMime)) {
    feedback.error(t('messages.imageInvalidType'))
    return
  }
  if (file.size <= 0 || file.size > DM_IMAGE_MAX_BYTES) {
    feedback.error(t('messages.imageTooLarge', { maxMb: DM_IMAGE_MAX_MB }))
    return
  }
  clearPendingImage()
  const expectedSession = sessionKey.value
  const expectedPeer = center.activeOtherUserId.value
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    pendingImageObjectUrl.value = URL.createObjectURL(file)
  }
  const task = uploader.createTask(file, 'IMAGE', 'PRIVATE_IMAGE')
  try {
    await task.start()
    if (unmounted || sessionKey.value !== expectedSession || center.activeOtherUserId.value !== expectedPeer) {
      return
    }
    const assetId = task.completion?.assetId
    if (task.status === 'completed' && assetId) {
      pendingMediaAssetId.value = assetId
    } else if (task.status !== 'canceled') {
      revokePendingObjectUrl()
      feedback.error(resolveErrorMessage(task.error, t, 'messages.imageUploadFailed'))
    }
  } catch (error) {
    if (task.status !== 'canceled') {
      revokePendingObjectUrl()
      feedback.error(resolveErrorMessage(error, t, 'messages.imageUploadFailed'))
    }
  } finally {
    uploader.removeTask(task)
  }
}

function messageImageUrl(assetId: string | null | undefined): string {
  if (!assetId || brokenMediaIds.value[assetId]) return ''
  return safeImageUrl(mediaAssetContentUrl(assetId))
}

function markMediaBroken(assetId: string) {
  brokenMediaIds.value = { ...brokenMediaIds.value, [assetId]: true }
}

function triggerImagePicker() {
  if (!center.connected.value || imageUploading.value) return
  imageInput.value?.click()
}

function onImageSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) void selectImageFile(file)
}

function openMessageImageLightbox(msg: ChatMessageDTO) {
  if (!msg.mediaAssetId || msg.recalledAt) return
  const imageMessages = activeMessages.value.filter(item => Boolean(item.mediaAssetId) && !item.recalledAt)
  const index = Math.max(0, imageMessages.findIndex(item => item.id === msg.id))
  const images = imageMessages.map(item => ({
    id: item.id,
    src: mediaAssetContentUrl(item.mediaAssetId!),
    alt: item.content?.trim() || t('messages.imagePreviewAlt'),
    caption: item.content?.trim() || undefined
  }))
  openImageLightbox({
    title: activeConversation.value?.otherUserName || t('messages.title'),
    images,
    index
  })
}
const interactionFilter = ref<NotificationInteractionSubCategory>('interactions')

const interactionFilterOptions = computed<Array<{
  key: NotificationInteractionSubCategory
  labelKey: string
  unreadCount: number
}>>(() => [
  { key: 'interactions', labelKey: 'messages.notifications.filters.all', unreadCount: notifications.interactionsUnreadCount.value },
  { key: 'replies', labelKey: 'messages.notifications.filters.replies', unreadCount: notifications.repliesUnreadCount.value },
  { key: 'mentions', labelKey: 'messages.notifications.filters.mentions', unreadCount: notifications.mentionsUnreadCount.value },
  { key: 'likes', labelKey: 'messages.notifications.filters.likes', unreadCount: notifications.likesUnreadCount.value }
])

watch(sessionKey, () => {
  interactionFilter.value = 'interactions'
}, { flush: 'sync' })

watch([isAuthenticated, sessionKey, activeTab, interactionFilter], ([authed, , tab, subFilter]) => {
  if (!authed) return
  if (tab === 'system') {
    void notifications.load('system')
  } else if (tab === 'interactions') {
    void notifications.load(subFilter)
  } else if (!notifications.system.loaded.value && !notifications.interactions.loaded.value) {
    void notifications.load('system')
  }
}, { immediate: true })

const activeBlocked = ref(false)
const blockBusy = ref(false)
const blockConfirmOpen = ref(false)
let blockStatusSeq = 0

watch(() => activeConversation.value?.otherUserId, async (otherId) => {
  const seq = ++blockStatusSeq
  activeBlocked.value = false
  blockConfirmOpen.value = false
  if (!otherId || !isAuthenticated.value) return
  try {
    const res = await fetchBlockStatus(String(otherId), { apiBase })
    if (seq === blockStatusSeq && String(activeConversation.value?.otherUserId) === String(otherId)) {
      activeBlocked.value = Boolean(res?.blocked)
    }
  } catch {
    if (seq === blockStatusSeq && String(activeConversation.value?.otherUserId) === String(otherId)) {
      activeBlocked.value = false
    }
  }
}, { immediate: true })

function onBlockToggleClick() {
  if (!activeConversation.value?.otherUserId || blockBusy.value) return
  if (activeBlocked.value) {
    void toggleBlockActiveUser()
  } else {
    blockConfirmOpen.value = true
  }
}

async function toggleBlockActiveUser() {
  const otherId = activeConversation.value?.otherUserId
  if (!otherId || blockBusy.value) return
  const unblocking = activeBlocked.value
  blockBusy.value = true
  try {
    if (unblocking) {
      await unblockUser(String(otherId), { apiBase })
      if (String(activeConversation.value?.otherUserId) === String(otherId)) {
        blockStatusSeq += 1
        activeBlocked.value = false
      }
      feedback.success(t('messages.unblockedSuccess'))
    } else {
      await blockUser(String(otherId), { apiBase })
      blockConfirmOpen.value = false
      if (String(activeConversation.value?.otherUserId) === String(otherId)) {
        blockStatusSeq += 1
        activeBlocked.value = true
      }
      feedback.success(t('messages.blockedSuccess'))
    }
  } catch {
    // Error handled by global interceptor
  } finally {
    blockBusy.value = false
  }
}

const activeNotificationCategory = computed<NotificationStreamCategory>(() =>
  activeTab.value === 'system' ? 'system' : interactionFilter.value
)

const activeNotifications = computed(() => notifications[activeNotificationCategory.value])
const visibleNotifications = computed(() => activeNotifications.value.items.value)

function retryActiveHistory() {
  if (activeMessages.value.length > 0) {
    void loadEarlierMessages()
  } else if (center.activeOtherUserId.value) {
    void selectConversation(center.activeOtherUserId.value)
  }
}

/** 审核结果类通知没有 actor，用系统文案；其余是"{actor} {动作}"。 */
function notificationText(item: NotificationItem): string {
  const key = `messages.notifications.types.${item.type}`
  const label = t(key)
  return label === key ? t('messages.notifications.types.fallback') : label
}

function isSystemNotification(item: NotificationItem): boolean {
  return item.actorId == null
}

/** 驳回类用「驳回原因」，下架、删除等用「原因」 */
function reasonText(item: NotificationItem): string {
  return t(item.type.endsWith('REJECTED') ? 'messages.notifications.rejectReason' : 'messages.notifications.reason', { reason: item.payload.reason })
}

async function openNotification(item: NotificationItem) {
  void notifications.markRead(item)
  const destination = notificationDestination(item)
  if (destination) await navigateTo(destination)
}
</script>

<template>
  <div data-testid="messages-page" class="flex h-full min-h-0 flex-col">
    <PageHeader
      class="shrink-0"
      icon="i-lucide-bell"
      :title="t('messages.title')"
      :description="t('messages.description')"
    >
      <template v-if="isAuthenticated" #actions>
        <NuxtLink
          to="/account/privacy"
          data-testid="messages-notification-settings"
          class="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <UIcon name="i-lucide-settings" class="size-3.5" aria-hidden="true" />
          <span>{{ t('messages.notifications.settings') }}</span>
        </NuxtLink>
      </template>
    </PageHeader>

    <div
      v-if="bootRefreshPending"
      data-testid="messages-boot-loading"
      class="mt-3 flex min-h-0 flex-1 items-center justify-center rounded-2xl bg-white dark:bg-slate-900"
      role="status"
    >
      <span class="size-7 animate-spin rounded-full border-2 border-[var(--md-sys-color-primary)] border-t-transparent" />
    </div>

    <div
      v-else-if="!isAuthenticated"
      data-testid="messages-guest"
      class="mx-auto mt-10 max-w-md rounded-[var(--md-sys-shape-extra-large)] bg-white p-8 text-center dark:bg-slate-900"
    >
      <UIcon name="i-lucide-message-circle" class="mx-auto size-10 text-slate-300 dark:text-slate-600" />
      <p class="mt-3 text-sm text-slate-500 dark:text-slate-400">
        {{ t('messages.guestHint') }}
      </p>
      <button
        data-testid="messages-guest-login"
        type="button"
        class="ui-surface--primary mt-5 inline-flex h-10 items-center gap-1.5 rounded-xl px-5 text-sm font-semibold transition-colors"
        @click="openAuthDialog('login')"
      >
        {{ t('messages.guestLogin') }}
      </button>
    </div>

    <div
      v-else
      data-testid="messages-shell"
      class="mt-3 grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden rounded-2xl bg-white dark:bg-slate-900 md:grid-cols-[18rem_minmax(0,1fr)]"
    >
      <aside
        data-testid="messages-sidebar"
        :aria-label="t('messages.sidebarLabel')"
        :class="[
          'flex min-h-0 flex-col border-slate-200 dark:border-slate-800 md:border-r',
          showChatOnMobile ? 'hidden md:flex' : 'flex'
        ]"
      >
        <div data-testid="messages-tabs" class="flex shrink-0 items-center gap-1 border-b border-slate-200 px-2 py-2 dark:border-slate-800">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            :data-testid="`messages-tab-${tab.key}`"
            type="button"
            class="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition"
            :class="activeTab === tab.key
              ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300'
              : 'text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'"
            @click="activeTab = tab.key"
          >
            <UIcon :name="tab.icon" class="size-4" />
            {{ t(tab.labelKey) }}
            <span
              v-if="tab.key === 'chats' && center.unreadTotal.value > 0"
              data-testid="messages-tab-chats-unread"
              class="ui-surface--error grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold leading-none"
            >
              {{ center.unreadTotal.value > 99 ? '99+' : center.unreadTotal.value }}
            </span>
            <span
              v-else-if="tab.key === 'system' && notifications.systemUnreadCount.value > 0"
              data-testid="messages-tab-system-unread"
              class="ui-surface--error grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold leading-none"
            >
              {{ notifications.systemUnreadCount.value > 99 ? '99+' : notifications.systemUnreadCount.value }}
            </span>
            <span
              v-else-if="tab.key === 'interactions' && notifications.interactionsUnreadCount.value > 0"
              data-testid="messages-tab-interactions-unread"
              class="ui-surface--error grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold leading-none"
            >
              {{ notifications.interactionsUnreadCount.value > 99 ? '99+' : notifications.interactionsUnreadCount.value }}
            </span>
          </button>
        </div>

        <div class="min-h-0 flex-1 overflow-y-auto">
          <ul v-if="activeTab === 'chats'" data-testid="messages-conversation-list" class="divide-y divide-slate-100 dark:divide-slate-800">
            <li v-if="center.pending.value && center.conversations.value.length === 0" class="px-4 py-6 text-center text-xs text-slate-400">
              {{ t('messages.loading') }}
            </li>
            <li v-else-if="center.error.value">
              <LoadErrorState compact :message="t('messages.loadFailed')" :pending="center.pending.value" retry-test-id="messages-list-retry" @retry="center.ensureReady().then(() => center.loadConversations())" />
            </li>
            <li v-else-if="center.conversations.value.length === 0" data-testid="messages-empty">
              <EmptyState compact icon="i-lucide-message-circle" :message="t('messages.empty')" />
            </li>
            <li
              v-for="conv in center.conversations.value"
              :key="conv.otherUserId"
              :class="[
                'group flex items-center gap-1 transition',
                center.activeOtherUserId.value === conv.otherUserId
                  ? 'bg-blue-50/60 dark:bg-blue-950/20'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
              ]"
            >
              <button
                type="button"
                :data-testid="`messages-conversation-${conv.otherUserId}`"
                :aria-current="center.activeOtherUserId.value === conv.otherUserId ? 'true' : undefined"
                class="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-3 py-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)]"
                @click="selectConversation(conv.otherUserId)"
              >
                <img
                  v-if="safeImageUrl(conv.otherUserAvatar)"
                  loading="lazy"
                  decoding="async"
                  :src="safeImageUrl(conv.otherUserAvatar)"
                  :alt="conv.otherUserName"
                  class="size-10 shrink-0 rounded-full object-cover"
                >
                <span
                  v-else
                  class="grid size-10 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
                >
                  <UIcon name="i-lucide-user" class="size-5" aria-hidden="true" />
                </span>
                <span class="block min-w-0 flex-1">
                  <span class="flex items-center justify-between gap-2">
                    <span class="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{{ conv.otherUserName }}</span>
                    <span class="shrink-0 text-[11px] text-slate-400">{{ formatTime(conv.time) }}</span>
                  </span>
                  <span class="flex items-center justify-between gap-2">
                    <span class="truncate text-xs text-slate-500 dark:text-slate-400">{{ collapseSmilies(conv.lastMessage, t('common.smilies.preview')) }}</span>
                    <span
                      v-if="conv.unreadCount > 0"
                      :data-testid="`messages-conversation-unread-${conv.otherUserId}`"
                      class="ui-surface--error grid h-4 min-w-4 shrink-0 place-items-center rounded-full px-1 text-[10px] font-bold leading-none"
                    >
                      {{ conv.unreadCount > 99 ? '99+' : conv.unreadCount }}
                    </span>
                  </span>
                </span>
              </button>
              <button
                type="button"
                :data-testid="`messages-conversation-hide-${conv.otherUserId}`"
                :aria-label="t('messages.hideConversation')"
                :title="t('messages.hideConversation')"
                class="mr-2 grid size-7 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-600 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)] dark:hover:bg-slate-700 dark:hover:text-slate-200 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                @click="requestHideConversation(conv)"
              >
                <UIcon name="i-lucide-eye-off" class="size-3.5" aria-hidden="true" />
              </button>
            </li>
            <li v-if="center.hasMoreConversations.value" class="px-4 py-3 text-center">
              <button
                type="button" :disabled="center.pending.value" class="text-sm text-blue-600 disabled:opacity-50"
                @click="center.loadConversations(true)"
              >
                {{ t(center.pending.value ? 'messages.loading' : 'messages.loadMore') }}
              </button>
            </li>
          </ul>

          <!-- 站内通知：系统通知（activeTab === 'system'）与互动通知（activeTab === 'interactions'，支持全部/回复/@我/点赞子筛选） -->
          <div v-else data-testid="messages-notifications">
            <div
              v-if="activeTab === 'interactions'"
              data-testid="notifications-interaction-filters"
              class="flex flex-wrap items-center gap-1.5 border-b border-slate-100 px-3 py-2 dark:border-slate-800"
            >
              <button
                v-for="chip in interactionFilterOptions"
                :key="chip.key"
                type="button"
                :data-testid="`notifications-filter-${chip.key}`"
                :aria-pressed="interactionFilter === chip.key ? 'true' : 'false'"
                class="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition"
                :class="interactionFilter === chip.key
                  ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300'
                  : 'bg-slate-100/80 text-slate-600 hover:bg-slate-100 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-800'"
                @click="interactionFilter = chip.key"
              >
                <span>{{ t(chip.labelKey) }}</span>
                <span
                  v-if="chip.unreadCount > 0"
                  :data-testid="`notifications-filter-${chip.key}-unread`"
                  class="ui-surface--error grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold leading-none"
                >
                  {{ chip.unreadCount > 99 ? '99+' : chip.unreadCount }}
                </span>
              </button>
            </div>
            <div
              v-if="visibleNotifications.length > 0"
              class="flex items-center justify-end border-b border-slate-100 px-3 py-1.5 dark:border-slate-800"
            >
              <button
                type="button"
                data-testid="notifications-mark-all"
                class="text-[11px] font-semibold text-blue-600 hover:underline disabled:opacity-50 dark:text-blue-300"
                :disabled="activeNotifications.unreadCount.value === 0"
                @click="notifications.markAll(activeNotificationCategory)"
              >
                {{ t('messages.notifications.markAll') }}
              </button>
            </div>
            <LoadErrorState v-if="activeNotifications.failed.value" compact :message="t('common.loadFailed')" :pending="activeNotifications.pending.value" retry-test-id="notifications-retry" @retry="notifications.load(activeNotificationCategory, true)" />
            <p v-else-if="activeNotifications.pending.value && visibleNotifications.length === 0" class="px-4 py-6 text-center text-xs text-slate-400">
              {{ t('messages.loading') }}
            </p>
            <EmptyState v-else-if="visibleNotifications.length === 0" data-testid="notifications-empty" compact :icon="activeTab === 'system' ? 'i-lucide-megaphone' : 'i-lucide-bell'" :message="t(activeTab === 'system' ? 'messages.notifications.emptySystem' : 'messages.notifications.empty')" />
            <ul v-else class="divide-y divide-slate-100 dark:divide-slate-800">
              <li
                v-for="item in visibleNotifications"
                :key="item.id"
              >
                <button
                  type="button"
                  :data-testid="`notification-${item.id}`"
                  class="flex w-full cursor-pointer items-start gap-3 px-3 py-3 text-left transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)] dark:hover:bg-slate-800/50"
                  @click="openNotification(item)"
                >
                  <img
                    v-if="safeImageUrl(item.actorAvatar)"
                    loading="lazy"
                    decoding="async"
                    :src="safeImageUrl(item.actorAvatar)"
                    :alt="item.actorName ?? ''"
                    class="size-9 shrink-0 rounded-full object-cover"
                  >
                  <span
                    v-else
                    class="grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
                  >
                    <UIcon :name="isSystemNotification(item) ? 'i-lucide-shield-check' : 'i-lucide-user'" class="size-4" aria-hidden="true" />
                  </span>
                  <span class="block min-w-0 flex-1">
                    <span class="block text-xs text-slate-700 dark:text-slate-200">
                      <span v-if="!isSystemNotification(item)" class="font-semibold">{{ item.actorName ?? t('messages.notifications.system') }}</span>
                      <span v-else class="font-semibold">{{ t('messages.notifications.system') }}</span>
                      {{ notificationText(item) }}
                    </span>
                    <span v-if="item.payload.topicTitle || item.payload.articleTitle || item.payload.title" class="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">
                      《{{ item.payload.topicTitle || item.payload.articleTitle || item.payload.title }}》
                    </span>
                    <span v-if="item.payload.excerpt" class="mt-0.5 block truncate text-[11px] text-slate-400">
                      {{ item.payload.excerpt }}
                    </span>
                    <span v-if="item.payload.reason && !item.type.startsWith('MODERATION_REPORT_')" class="mt-0.5 block text-[11px] text-orange-500">
                      {{ reasonText(item) }}
                    </span>
                    <span v-if="item.payload.handleNote || item.payload.reviewNote" class="mt-0.5 block break-words text-[11px] text-slate-500 dark:text-slate-400">
                      {{ t('messages.notifications.note', { note: item.payload.handleNote || item.payload.reviewNote }) }}
                    </span>
                    <!-- 订单与售后：订单号、物流、金额或积分、拒绝原因这些事实，一条一行 -->
                    <span
                      v-for="detail in commerceNotificationDetails(item, t)"
                      :key="detail.key"
                      :data-testid="`notification-${item.id}-${detail.key}`"
                      class="mt-0.5 block break-words text-[11px]"
                      :class="detail.emphasis ? 'text-orange-500' : 'text-slate-500 dark:text-slate-400'"
                    >
                      {{ detail.text }}
                    </span>
                    <span class="mt-1 block text-[11px] text-slate-400">{{ formatTime(item.createdAt) }}</span>
                  </span>
                  <span
                    v-if="!item.read"
                    :data-testid="`notification-unread-${item.id}`"
                    class="mt-1.5 size-2 shrink-0 rounded-full bg-red-500"
                  />
                </button>
              </li>
            </ul>
            <LoadErrorState
              v-if="activeNotifications.loadMoreError.value"
              compact
              :message="t('common.loadFailed')"
              :pending="activeNotifications.loadingMore.value"
              retry-test-id="notifications-load-more-retry"
              @retry="notifications.loadMore(activeNotificationCategory)"
            />
            <div v-else-if="activeNotifications.hasMore.value" class="px-4 py-3 text-center">
              <button
                type="button"
                data-testid="notifications-load-more"
                class="text-xs font-semibold text-blue-600 hover:underline disabled:opacity-50 dark:text-blue-300"
                :disabled="activeNotifications.loadingMore.value"
                @click="notifications.loadMore(activeNotificationCategory)"
              >
                {{ t('messages.notifications.loadMore') }}
              </button>
            </div>
          </div>
        </div>
      </aside>

      <section
        data-testid="messages-chat"
        :class="[
          'flex min-h-0 flex-col',
          !showChatOnMobile && 'hidden md:flex'
        ]"
      >
        <LoadErrorState v-if="contactError" compact :message="t('pages.market.shop.contactFailed')" :pending="contactPending" retry-test-id="shop-contact-retry" @retry="retryContact" />
        <p v-else-if="contactPending" role="status" class="p-4 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('messages.loading') }}
        </p>
        <header
          v-if="activeConversation"
          data-testid="messages-chat-header"
          class="flex shrink-0 items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800"
        >
          <button
            data-testid="messages-chat-back"
            type="button"
            class="grid size-9 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 md:hidden"
            :aria-label="t('messages.back')"
            @click="backToList"
          >
            <UIcon name="i-lucide-arrow-left" class="size-5" />
          </button>
          <img
            v-if="safeImageUrl(activeConversation.otherUserAvatar)"
            loading="lazy"
            decoding="async"
            :src="safeImageUrl(activeConversation.otherUserAvatar)"
            :alt="activeConversation.otherUserName"
            class="size-9 shrink-0 rounded-full object-cover"
          >
          <span
            v-else
            class="grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
          >
            <UIcon name="i-lucide-user" class="size-5" />
          </span>
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
              {{ activeConversation.otherUserName }}
            </p>
            <p class="text-[11px] text-slate-400">
              <span v-if="center.connected.value" class="text-emerald-500">●</span>
              <span v-else class="text-slate-300">●</span>
              <span class="ml-1">{{ center.connected.value ? t('messages.connectionReady') : t('messages.connectionLost') }}</span>
            </p>
          </div>
          <button
            data-testid="messages-block-toggle"
            type="button"
            :disabled="blockBusy"
            class="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-slate-200 px-3 text-xs font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            @click="onBlockToggleClick"
          >
            <UIcon :name="activeBlocked ? 'i-lucide-user-check' : 'i-lucide-ban'" class="size-3.5" />
            <span>{{ activeBlocked ? t('messages.unblockUser') : t('messages.blockUser') }}</span>
          </button>
        </header>
        <div
          v-else-if="!contactPending && !contactError"
          data-testid="messages-chat-placeholder"
          class="grid flex-1 place-items-center text-sm text-slate-400"
        >
          <div class="text-center">
            <UIcon name="i-lucide-message-circle" class="mx-auto size-10 text-slate-300 dark:text-slate-600" />
            <p class="mt-3 text-xs">
              {{ t('messages.placeholder') }}
            </p>
          </div>
        </div>

        <ShopConversationContext v-if="shopContact && activeConversation" :contact="shopContact" @insert-product="insertShopProduct" @insert-order="insertShopOrder" />

        <div
          v-if="activeConversation"
          ref="messageScroll"
          data-testid="messages-chat-scroll"
          class="min-h-0 flex-1 space-y-3 overflow-y-auto bg-white px-4 py-4 dark:bg-slate-900"
        >
          <p v-if="center.activePending.value && activeMessages.length === 0" class="text-center text-xs text-slate-400">
            {{ t('messages.loading') }}
          </p>
          <LoadErrorState v-else-if="center.activeError.value" compact :message="t('messages.loadFailed')" :pending="center.activePending.value || center.activeLoadingMore.value" :retryable="Boolean(center.activeOtherUserId.value)" retry-test-id="messages-history-retry" @retry="retryActiveHistory" />
          <EmptyState v-else-if="activeMessages.length === 0" compact icon="i-lucide-message-circle" :message="t('messages.chatEmpty')" />
          <div v-if="center.activeHasMore.value && !center.activeError.value" class="mb-3 text-center">
            <md-text-button data-testid="messages-load-earlier" :disabled="center.activeLoadingMore.value" @click="loadEarlierMessages">
              {{ t(center.activeLoadingMore.value ? 'messages.loading' : 'messages.loadEarlier') }}
            </md-text-button>
          </div>
          <TransitionGroup
            name="bubble"
            tag="div"
            class="space-y-3"
          >
            <div
              v-for="msg in activeMessages"
              :key="msg.clientId ?? msg.id"
              :data-testid="`messages-bubble-${msg.id}`"
              :data-mine="msg.senderId === myId ? 'true' : 'false'"
              :data-pending="msg.pending ? 'true' : 'false'"
              :data-recalled="msg.recalledAt ? 'true' : 'false'"
              :class="['flex', msg.recalledAt ? 'justify-center' : (msg.senderId === myId ? 'justify-end' : 'justify-start')]"
            >
              <div
                v-if="msg.recalledAt"
                :data-testid="`messages-recalled-${msg.id}`"
                class="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400"
              >
                {{ msg.senderId === myId ? t('messages.recalledSelf') : t('messages.recalledPeer') }}
              </div>
              <div
                v-else
                :class="[
                  'max-w-[75%] rounded-2xl px-3.5 py-2.5 text-sm transition-opacity duration-300',
                  msg.senderId === myId
                    ? 'rounded-br-md bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                    : 'rounded-bl-md bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]',
                  msg.pending ? 'opacity-70' : 'opacity-100'
                ]"
              >
                <button
                  v-if="msg.mediaAssetId"
                  type="button"
                  :data-testid="`messages-image-${msg.id}`"
                  :aria-label="t('messages.imagePreviewAlt')"
                  class="block overflow-hidden rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80"
                  :class="msg.content ? 'mb-2' : ''"
                  @click="openMessageImageLightbox(msg)"
                >
                  <img
                    v-if="messageImageUrl(msg.mediaAssetId)"
                    :src="messageImageUrl(msg.mediaAssetId)"
                    :alt="msg.content || t('messages.imagePreviewAlt')"
                    loading="lazy"
                    decoding="async"
                    class="max-h-60 max-w-[240px] rounded-xl object-cover transition-transform duration-200 hover:scale-[1.02]"
                    @error="markMediaBroken(msg.mediaAssetId)"
                  >
                  <span
                    v-else
                    class="grid h-28 w-40 place-items-center rounded-xl bg-black/15 text-current/70"
                  >
                    <UIcon name="i-lucide-image-off" class="size-6" />
                  </span>
                </button>
                <p v-if="msg.content" class="whitespace-pre-wrap break-words">
                  <SmileyText :text="msg.content" />
                </p>
                <p
                  :class="[
                    'mt-1 flex items-center gap-1.5 text-[10px]',
                    msg.senderId === myId ? 'justify-end opacity-75' : 'text-[var(--md-sys-color-on-surface-variant)]'
                  ]"
                >
                  <button
                    v-if="isRecallable(msg)"
                    type="button"
                    :data-testid="`messages-recall-${msg.id}`"
                    :disabled="Boolean(recallingIds[msg.id])"
                    class="cursor-pointer underline-offset-2 hover:underline disabled:opacity-50"
                    @click="onRecallMessage(msg)"
                  >
                    {{ recallingIds[msg.id] ? t('messages.recalling') : t('messages.recall') }}
                  </button>
                  <span>{{ formatTime(msg.createdAt) }}</span>
                  <span v-if="msg.senderId === myId" class="inline-flex items-center">
                    <span v-if="msg.errorMessage" data-testid="messages-send-error" class="text-red-200 dark:text-red-300">
                      {{ msg.errorMessage }}
                    </span>
                    <button
                      v-else-if="msg.status === -1 || msg.unconfirmed" type="button"
                      :disabled="!center.connected.value" class="inline-flex items-center gap-1 underline disabled:opacity-60"
                      @click="center.retryMessage(msg)"
                    >
                      {{ t(msg.unconfirmed ? 'messages.unconfirmed' : 'messages.sendFailed') }} · {{ t('messages.retrySend') }}
                    </button>
                    <template v-else-if="msg.pending">
                      <!-- pending：转圈 spinner，模仿 Telegram 的「发送中」动画 -->
                      <UIcon name="i-lucide-loader-2" class="size-3 animate-spin" :title="t('messages.sending')" />
                    </template>
                    <template v-else-if="msg.status === 2">
                      <!-- 已读：双勾 -->
                      <UIcon name="i-lucide-check-check" class="size-3.5" :title="t('messages.read')" />
                    </template>
                    <template v-else>
                      <!-- 已送达：单勾 -->
                      <UIcon name="i-lucide-check" class="size-3.5" :title="t('messages.delivered')" />
                    </template>
                  </span>
                </p>
              </div>
            </div>
          </TransitionGroup>
        </div>

        <div
          v-if="activeConversation && (imageUploading || pendingMediaAssetId)"
          data-testid="messages-image-composer-bar"
          class="flex shrink-0 items-center gap-3 border-t border-slate-100 bg-slate-50/80 px-4 py-2 dark:border-slate-800 dark:bg-slate-800/60"
        >
          <div class="relative size-12 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <img
              v-if="pendingImagePreviewSrc"
              :src="pendingImagePreviewSrc"
              :alt="t('messages.imagePreviewAlt')"
              class="size-full object-cover"
              :class="imageUploading ? 'opacity-60' : 'opacity-100'"
            >
            <span v-else class="grid size-full place-items-center text-slate-400">
              <UIcon name="i-lucide-image" class="size-5" />
            </span>
          </div>
          <div class="min-w-0 flex-1">
            <template v-if="imageUploading">
              <p data-testid="messages-image-uploading" class="text-xs font-medium text-slate-600 dark:text-slate-300">
                {{ t('messages.uploadingImage', { progress: imageUploadProgress }) }}
              </p>
              <div class="mt-1.5 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div
                  class="h-full rounded-full bg-[var(--md-sys-color-primary)] transition-[width] duration-200"
                  :style="{ width: `${Math.min(100, Math.max(4, imageUploadProgress))}%` }"
                />
              </div>
            </template>
            <p v-else data-testid="messages-image-preview" class="text-xs text-slate-600 dark:text-slate-300">
              {{ t('messages.imagePreviewAlt') }}
            </p>
          </div>
          <button
            type="button"
            :data-testid="imageUploading ? 'messages-image-cancel' : 'messages-image-remove'"
            :aria-label="imageUploading ? t('messages.cancelUpload') : t('messages.removeImage')"
            class="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg px-2 text-xs text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-700 dark:text-slate-300 dark:hover:bg-slate-700"
            @click="clearPendingImage"
          >
            <UIcon name="i-lucide-x" class="size-3.5" />
            <span>{{ imageUploading ? t('messages.cancelUpload') : t('messages.removeImage') }}</span>
          </button>
        </div>

        <form
          v-if="activeConversation"
          data-testid="messages-chat-form"
          class="flex shrink-0 items-center gap-2 border-t border-slate-200 bg-white px-3 py-3 dark:border-slate-800 dark:bg-slate-900"
          @submit="onSubmit"
        >
          <input
            ref="imageInput"
            data-testid="messages-image-input"
            type="file"
            :accept="DM_IMAGE_ACCEPT"
            class="hidden"
            @change="onImageSelected"
          >
          <button
            data-testid="messages-image-picker"
            type="button"
            :aria-label="t('messages.pickImage')"
            :title="t('messages.pickImage')"
            :disabled="!center.connected.value || imageUploading"
            class="grid size-10 shrink-0 place-items-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            @click="triggerImagePicker"
          >
            <UIcon :name="imageUploading ? 'i-lucide-loader-2' : 'i-lucide-image-plus'" :class="['size-5', imageUploading && 'animate-spin']" />
          </button>
          <input
            v-model="draft"
            data-testid="messages-chat-input"
            type="text"
            maxlength="2000"
            :aria-label="t('messages.inputPlaceholder')"
            :placeholder="t('messages.inputPlaceholder')"
            class="h-10 min-w-0 flex-1 rounded-xl bg-slate-100 px-4 text-sm outline-none ring-blue-500/20 placeholder:text-slate-400 focus:ring-4 dark:bg-slate-800 dark:text-slate-100"
          >
          <!-- 聊天底栏的表情按钮贴在发送键左边，面板要向左展开才不会越过输入框右缘 -->
          <SmileyPicker placement="top" align="end" @select="draft += $event" />
          <button
            data-testid="messages-chat-send"
            type="submit"
            :class="[
              'ui-surface--primary group inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-transform duration-150 active:scale-95 disabled:opacity-60 disabled:active:scale-100',
              sendBurst && 'send-burst'
            ]"
            :disabled="!canSend"
          >
            <UIcon
              name="i-lucide-send"
              class="size-4 transition-transform duration-200 group-active:translate-x-0.5 group-active:-translate-y-0.5"
            />
            {{ t('messages.send') }}
          </button>
        </form>
      </section>
    </div>

    <ConfirmDialog
      :open="Boolean(hideTarget)"
      :title="t('messages.hideConversationTitle')"
      :message="t('messages.hideConversationConfirm', { name: hideTarget?.otherUserName ?? '' })"
      :confirm-label="t('messages.hideConversationAction')"
      :submitting="hideSubmitting"
      test-id="messages-hide-dialog"
      confirm-test-id="messages-hide-confirm"
      @close="cancelHideConversation"
      @confirm="confirmHideConversation"
    />

    <ConfirmDialog
      :open="blockConfirmOpen"
      :title="t('userHome.block.confirmTitle')"
      :message="activeConversation ? t('userHome.block.confirmMessage', { name: activeConversation.otherUserName }) : ''"
      :confirm-label="t('userHome.block.confirmAction')"
      :submitting="blockBusy"
      test-id="messages-block-confirm"
      confirm-test-id="messages-block-confirm-submit"
      @close="blockConfirmOpen = false"
      @confirm="toggleBlockActiveUser"
    />
  </div>
</template>

<style scoped>
/*
 * 气泡进出场：
 *   - 入场（bubble-enter-*）：从下方稍微抬起 + 透明度淡入，模仿 Telegram 新消息冒出
 *   - 出场（bubble-leave-*）：原地缩小 + 淡出。注意不要用 position:absolute 让脱流，
 *     否则切换会话时整堆气泡会从父容器逃逸、挤到视口顶部"乱飘"。
 *   - bubble-move：列表内位置变化（比如新消息插入导致旧消息上移）的过渡
 */
.bubble-enter-active,
.bubble-leave-active,
.bubble-move {
  transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease-out;
}
.bubble-enter-from {
  opacity: 0;
  transform: translateY(8px) scale(0.96);
}
.bubble-leave-to {
  opacity: 0;
  transform: scale(0.96);
}
/*
 * 发送按钮的"飞出"反馈：sendBurst 一旦置 true，按钮的 send-icon 从原位向右上飞一下，
 * 同时按钮整体轻微脉冲。比单纯依赖 :active 更可靠——按钮在 draft 清空瞬间会被 disable，
 * :active 来不及播完。
 */
@keyframes send-burst-pulse {
  0%   { transform: scale(1); }
  35%  { transform: scale(0.94); }
  70%  { transform: scale(1.04); }
  100% { transform: scale(1); }
}
.send-burst {
  animation: send-burst-pulse 240ms cubic-bezier(0.22, 1, 0.36, 1);
}
.send-burst :deep(svg),
.send-burst :deep(.iconify) {
  animation: send-burst-icon 260ms cubic-bezier(0.22, 1, 0.36, 1);
}
@keyframes send-burst-icon {
  0%   { transform: translate(0, 0); }
  50%  { transform: translate(2px, -3px); }
  100% { transform: translate(0, 0); }
}
@media (prefers-reduced-motion: reduce) {
  .bubble-enter-active,
  .bubble-leave-active,
  .bubble-move {
    transition: none;
  }
  .send-burst,
  .send-burst :deep(svg),
  .send-burst :deep(.iconify) {
    animation: none;
  }
}
</style>
