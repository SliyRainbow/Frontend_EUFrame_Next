<script setup lang="ts">
import PageHeader from '../components/content/common/PageHeader.vue'
import { useMessagesPage } from '../composables/messaging/useMessagesPage'
import { safeImageUrl } from '../composables/ui/useSafeUrl'

const {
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
} = useMessagesPage()
</script>

<template>
  <div data-testid="messages-page">
    <PageHeader
      icon="i-lucide-bell"
      :title="t('messages.title')"
      :description="t('messages.description')"
    />

    <div
      v-if="!isAuthenticated"
      data-testid="messages-guest"
      class="mx-auto mt-10 max-w-md rounded-[var(--md-sys-shape-extra-large)] border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <UIcon name="i-lucide-message-circle" class="mx-auto size-10 text-slate-300 dark:text-slate-600" />
      <p class="mt-3 text-sm text-slate-500 dark:text-slate-400">{{ t('messages.guestHint') }}</p>
      <button
        data-testid="messages-guest-login"
        type="button"
        class="mt-5 inline-flex h-10 items-center gap-1.5 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-500"
        @click="goToAuthPage('login')"
      >
        {{ t('messages.guestLogin') }}
      </button>
    </div>

    <div
      v-else
      data-testid="messages-shell"
      class="mt-3 grid h-[calc(100dvh-11.5rem)] grid-cols-1 gap-3 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 sm:h-[calc(100dvh-15rem)] md:grid-cols-[18rem_minmax(0,1fr)]"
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
          </button>
        </div>

        <div class="min-h-0 flex-1 overflow-y-auto">
          <ul v-if="activeTab === 'chats'" data-testid="messages-conversation-list" class="divide-y divide-slate-100 dark:divide-slate-800">
            <li v-if="center.pending.value && center.conversations.value.length === 0" class="px-4 py-6 text-center text-xs text-slate-400">
              {{ t('messages.loading') }}
            </li>
            <li v-else-if="center.conversations.value.length === 0" data-testid="messages-empty" class="px-4 py-10 text-center text-xs text-slate-400">
              {{ t('messages.empty') }}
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
                  <span class="truncate text-xs text-slate-500 dark:text-slate-400">{{ conv.lastMessage }}</span>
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
          </ul>

          <div v-else data-testid="messages-stub-panel" class="px-4 py-12 text-center">
            <UIcon
              :name="activeTab === 'system' ? 'i-lucide-megaphone' : 'i-lucide-heart'"
              class="mx-auto size-8 text-slate-300 dark:text-slate-600"
            />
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
              <span class="ml-1">{{ center.connected.value ? t('messages.online') : t('messages.offline') }}</span>
            </p>
          </div>
        </header>
        <div
          v-else
          data-testid="messages-chat-placeholder"
          class="grid flex-1 place-items-center text-sm text-slate-400"
        >
          <div class="text-center">
            <UIcon name="i-lucide-message-circle" class="mx-auto size-10 text-slate-300 dark:text-slate-600" />
            <p class="mt-3 text-xs">{{ t('messages.placeholder') }}</p>
          </div>
        </div>

        <div
          v-if="activeConversation"
          ref="messageScroll"
          data-testid="messages-chat-scroll"
          class="min-h-0 flex-1 space-y-3 overflow-y-auto bg-white px-4 py-4 dark:bg-slate-900"
        >
          <p v-if="center.activePending.value && activeMessages.length === 0" class="text-center text-xs text-slate-400">
            {{ t('messages.loading') }}
          </p>
          <p v-else-if="activeMessages.length === 0" class="text-center text-xs text-slate-400">
            {{ t('messages.chatEmpty') }}
          </p>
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
                  'max-w-[75%] rounded-2xl px-3 py-2 text-sm shadow-sm transition-opacity duration-300',
                  msg.senderId === myId
                    ? 'bg-blue-600 text-white'
                    : 'bg-white text-slate-700 dark:bg-slate-800 dark:text-slate-200',
                  msg.pending ? 'opacity-70' : 'opacity-100'
                ]"
              >
                <p class="whitespace-pre-wrap break-words">{{ msg.content }}</p>
                <p
                  :class="[
                    'mt-1 flex items-center gap-1 text-[10px]',
                    msg.senderId === myId ? 'justify-end text-blue-100/80' : 'text-slate-400'
                  ]"
                >
                  <span>{{ formatTime(msg.createdAt) }}</span>
                  <span v-if="msg.senderId === myId" class="inline-flex items-center">
                    <template v-if="msg.status === -1">
                      <UIcon name="i-lucide-circle-alert" class="size-3 text-red-300" :title="t('messages.sendFailed')" />
                    </template>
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
            class="h-10 flex-1 rounded-xl bg-slate-100 px-4 text-sm outline-none ring-blue-500/20 placeholder:text-slate-400 focus:ring-4 dark:bg-slate-800 dark:text-slate-100"
            :disabled="!center.connected.value"
          >
          <button
            data-testid="messages-chat-send"
            type="submit"
            :class="[
              'group inline-flex h-10 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition-transform duration-150 hover:bg-blue-500 active:scale-95 disabled:opacity-60 disabled:active:scale-100',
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
