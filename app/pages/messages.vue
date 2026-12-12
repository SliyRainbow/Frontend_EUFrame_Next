<script setup lang="ts">
import EmptyState from '../components/ui/EmptyState.vue'
import LoadErrorState from '../components/ui/LoadErrorState.vue'
import ShopConversationContext from '../components/commerce/ShopConversationContext.vue'
import { watch } from 'vue'
import { navigateTo } from '#imports'
import PageHeader from '../components/content/common/PageHeader.vue'
import SmileyPicker from '../components/shared/SmileyPicker.vue'
import SmileyText from '../components/shared/SmileyText.vue'
import { useMessagesPage } from '../composables/message/useMessagesPage'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useNotifications } from '../composables/message/useNotifications'
import { safeImageUrl } from '../utils/safeUrl'
import { notificationDestination } from '../features/message/presentation/notificationDestination'
import { commerceNotificationDetails } from '../features/message/presentation/notificationDetails'
import { collapseSmilies } from '../utils/smilies'
import type { NotificationItem } from '../features/message/api/notifications'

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
} = useMessagesPage()

// 互动通知：首次切到"互动"tab 才加载
const notifications = useNotifications()
const { sessionKey } = useAuthSession()
watch([activeTab, isAuthenticated, sessionKey], ([tab, authed]) => {
  if (tab === 'interactions' && authed) void notifications.load()
}, { immediate: true })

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
    />

    <div
      v-if="!isAuthenticated"
      data-testid="messages-guest"
      class="mx-auto mt-10 max-w-md rounded-[var(--md-sys-shape-extra-large)] bg-white p-8 text-center dark:bg-slate-900"
    >
      <UIcon name="i-lucide-message-circle" class="mx-auto size-10 text-slate-300 dark:text-slate-600" />
      <p class="mt-3 text-sm text-slate-500 dark:text-slate-400">{{ t('messages.guestHint') }}</p>
      <button
        data-testid="messages-guest-login"
        type="button"
        class="mt-5 inline-flex h-10 items-center gap-1.5 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-500"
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
              v-if="tab.key === 'interactions' && notifications.unreadCount.value > 0"
              data-testid="messages-tab-interactions-unread"
              class="grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white"
            >
              {{ notifications.unreadCount.value > 99 ? '99+' : notifications.unreadCount.value }}
            </span>
          </button>
        </div>

        <div class="min-h-0 flex-1 overflow-y-auto">
          <ul v-if="activeTab === 'chats'" data-testid="messages-conversation-list" class="divide-y divide-slate-100 dark:divide-slate-800">
            <li v-if="center.pending.value && center.conversations.value.length === 0" class="px-4 py-6 text-center text-xs text-slate-400">
              {{ t('messages.loading') }}
            </li>
            <li v-else-if="center.error.value"><LoadErrorState compact :message="t('messages.loadFailed')" retry-test-id="messages-list-retry" @retry="center.ensureReady().then(() => center.loadConversations())" /></li>
            <li v-else-if="center.conversations.value.length === 0" data-testid="messages-empty">
              <EmptyState compact icon="i-lucide-message-circle" :message="t('messages.empty')" />
            </li>
            <li
              v-for="conv in center.conversations.value"
              :key="conv.otherUserId"
              :data-testid="`messages-conversation-${conv.otherUserId}`"
              :class="[
                'flex cursor-pointer items-center gap-3 px-3 py-3 transition',
                center.activeOtherUserId.value === conv.otherUserId
                  ? 'bg-blue-50/60 dark:bg-blue-950/20'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
              ]"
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
                <UIcon name="i-lucide-user" class="size-5" />
              </span>
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-2">
                  <span class="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{{ conv.otherUserName }}</span>
                  <span class="shrink-0 text-[11px] text-slate-400">{{ formatTime(conv.time) }}</span>
                </div>
                <div class="flex items-center justify-between gap-2">
                  <span class="truncate text-xs text-slate-500 dark:text-slate-400">{{ collapseSmilies(conv.lastMessage, t('common.smilies.preview')) }}</span>
                  <span
                    v-if="conv.unreadCount > 0"
                    :data-testid="`messages-conversation-unread-${conv.otherUserId}`"
                    class="grid h-4 min-w-4 shrink-0 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white"
                  >
                    {{ conv.unreadCount > 99 ? '99+' : conv.unreadCount }}
                  </span>
                </div>
              </div>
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

          <!-- 互动通知：回帖 / 采纳 / 审核结果 -->
          <div v-else-if="activeTab === 'interactions'" data-testid="messages-notifications">
            <div
              v-if="notifications.items.value.length > 0"
              class="flex items-center justify-end border-b border-slate-100 px-3 py-1.5 dark:border-slate-800"
            >
              <button
                type="button"
                data-testid="notifications-mark-all"
                class="text-[11px] font-semibold text-blue-600 hover:underline disabled:opacity-50 dark:text-blue-300"
                :disabled="notifications.unreadCount.value === 0"
                @click="notifications.markAll()"
              >
                {{ t('messages.notifications.markAll') }}
              </button>
            </div>
            <LoadErrorState v-if="notifications.failed.value" compact :message="t('common.loadFailed')" retry-test-id="notifications-retry" @retry="notifications.load(true)" />
            <p v-else-if="notifications.pending.value && notifications.items.value.length === 0" class="px-4 py-6 text-center text-xs text-slate-400">
              {{ t('messages.loading') }}
            </p>
            <EmptyState v-else-if="notifications.items.value.length === 0" data-testid="notifications-empty" compact icon="i-lucide-bell" :message="t('messages.notifications.empty')" />
            <ul v-else class="divide-y divide-slate-100 dark:divide-slate-800">
              <li
                v-for="item in notifications.items.value"
                :key="item.id"
                :data-testid="`notification-${item.id}`"
                class="flex cursor-pointer items-start gap-3 px-3 py-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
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
                  <UIcon :name="isSystemNotification(item) ? 'i-lucide-shield-check' : 'i-lucide-user'" class="size-4" />
                </span>
                <div class="min-w-0 flex-1">
                  <p class="text-xs text-slate-700 dark:text-slate-200">
                    <span v-if="!isSystemNotification(item)" class="font-semibold">{{ item.actorName ?? t('messages.notifications.system') }}</span>
                    <span v-else class="font-semibold">{{ t('messages.notifications.system') }}</span>
                    {{ notificationText(item) }}
                  </p>
                  <p v-if="item.payload.topicTitle || item.payload.title" class="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    《{{ item.payload.topicTitle || item.payload.title }}》
                  </p>
                  <p v-if="item.payload.excerpt" class="mt-0.5 truncate text-[11px] text-slate-400">
                    {{ item.payload.excerpt }}
                  </p>
                  <p v-if="item.payload.reason" class="mt-0.5 text-[11px] text-orange-500">
                    {{ reasonText(item) }}
                  </p>
                  <!-- 订单与售后：订单号、物流、金额或积分、拒绝原因这些事实，一条一行 -->
                  <p
                    v-for="detail in commerceNotificationDetails(item, t)"
                    :key="detail.key"
                    :data-testid="`notification-${item.id}-${detail.key}`"
                    class="mt-0.5 break-words text-[11px]"
                    :class="detail.emphasis ? 'text-orange-500' : 'text-slate-500 dark:text-slate-400'"
                  >
                    {{ detail.text }}
                  </p>
                  <p class="mt-1 text-[11px] text-slate-400">{{ formatTime(item.createdAt) }}</p>
                </div>
                <span
                  v-if="!item.read"
                  :data-testid="`notification-unread-${item.id}`"
                  class="mt-1.5 size-2 shrink-0 rounded-full bg-red-500"
                />
              </li>
            </ul>
            <div v-if="notifications.hasMore.value" class="px-4 py-3 text-center">
              <button
                type="button"
                data-testid="notifications-load-more"
                class="text-xs font-semibold text-blue-600 hover:underline disabled:opacity-50 dark:text-blue-300"
                :disabled="notifications.loadingMore.value"
                @click="notifications.loadMore()"
              >
                {{ t('messages.notifications.loadMore') }}
              </button>
            </div>
          </div>

          <div v-else data-testid="messages-stub-panel" class="px-4 py-12 text-center">
            <UIcon name="i-lucide-megaphone" class="mx-auto size-8 text-slate-300 dark:text-slate-600" />
            <p class="mt-3 text-xs text-slate-400">{{ t('messages.stubComing') }}</p>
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
        <p v-else-if="contactPending" role="status" class="p-4 text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('messages.loading') }}</p>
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
            <p class="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{{ activeConversation.otherUserName }}</p>
            <p class="text-[11px] text-slate-400">
              <span v-if="center.connected.value" class="text-emerald-500">●</span>
              <span v-else class="text-slate-300">●</span>
              <span class="ml-1">{{ center.connected.value ? t('messages.connectionReady') : t('messages.connectionLost') }}</span>
            </p>
          </div>
        </header>
        <div
          v-else-if="!contactPending && !contactError"
          data-testid="messages-chat-placeholder"
          class="grid flex-1 place-items-center text-sm text-slate-400"
        >
          <div class="text-center">
            <UIcon name="i-lucide-message-circle" class="mx-auto size-10 text-slate-300 dark:text-slate-600" />
            <p class="mt-3 text-xs">{{ t('messages.placeholder') }}</p>
          </div>
        </div>

        <ShopConversationContext v-if="shopContact && activeConversation" :contact="shopContact" @insert-product="insertShopProduct" />

        <div
          v-if="activeConversation"
          ref="messageScroll"
          data-testid="messages-chat-scroll"
          class="min-h-0 flex-1 space-y-3 overflow-y-auto bg-white px-4 py-4 dark:bg-slate-900"
        >
          <p v-if="center.activePending.value && activeMessages.length === 0" class="text-center text-xs text-slate-400">
            {{ t('messages.loading') }}
          </p>
          <LoadErrorState v-else-if="center.activeError.value" compact :message="t('messages.loadFailed')" :retryable="Boolean(activeMessages.length === 0 && center.activeOtherUserId.value)" retry-test-id="messages-history-retry" @retry="center.activeOtherUserId.value && selectConversation(center.activeOtherUserId.value)" />
          <EmptyState v-else-if="activeMessages.length === 0" compact icon="i-lucide-message-circle" :message="t('messages.chatEmpty')" />
          <div v-if="center.activeHasMore.value" class="mb-3 text-center">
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
              :class="['flex', msg.senderId === myId ? 'justify-end' : 'justify-start']"
            >
              <div
                :class="[
                  'max-w-[75%] rounded-2xl px-3.5 py-2.5 text-sm transition-opacity duration-300',
                  msg.senderId === myId
                    ? 'rounded-br-md bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                    : 'rounded-bl-md bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]',
                  msg.pending ? 'opacity-70' : 'opacity-100'
                ]"
              >
                <p class="whitespace-pre-wrap break-words"><SmileyText :text="msg.content" /></p>
                <p
                  :class="[
                    'mt-1 flex items-center gap-1 text-[10px]',
                    msg.senderId === myId ? 'justify-end opacity-75' : 'text-[var(--md-sys-color-on-surface-variant)]'
                  ]"
                >
                  <span>{{ formatTime(msg.createdAt) }}</span>
                  <span v-if="msg.senderId === myId" class="inline-flex items-center">
                    <button
                      v-if="msg.status === -1 || msg.unconfirmed" type="button"
                      :disabled="!center.connected.value" class="inline-flex items-center gap-1 underline disabled:opacity-60"
                      @click="center.retryMessage(msg)">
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

        <form
          v-if="activeConversation"
          data-testid="messages-chat-form"
          class="flex shrink-0 items-center gap-2 border-t border-slate-200 bg-white px-3 py-3 dark:border-slate-800 dark:bg-slate-900"
          @submit="onSubmit"
        >
          <input
            v-model="draft"
            data-testid="messages-chat-input"
            type="text"
            maxlength="2000"
            :placeholder="t('messages.inputPlaceholder')"
            class="h-10 min-w-0 flex-1 rounded-xl bg-slate-100 px-4 text-sm outline-none ring-blue-500/20 placeholder:text-slate-400 focus:ring-4 dark:bg-slate-800 dark:text-slate-100"
          >
          <!-- 聊天底栏的表情按钮贴在发送键左边，面板要向左展开才不会越过输入框右缘 -->
          <SmileyPicker placement="top" align="end" @select="draft += $event" />
          <button
            data-testid="messages-chat-send"
            type="submit"
            :class="[
              'group inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition-transform duration-150 hover:bg-blue-500 active:scale-95 disabled:opacity-60 disabled:active:scale-100',
              sendBurst && 'send-burst'
            ]"
            :disabled="!center.connected.value || !draft.trim()"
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
</style>
