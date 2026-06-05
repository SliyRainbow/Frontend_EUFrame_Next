<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n, useRoute, useRouter } from '#imports'
import PageHeader from '../components/content/common/PageHeader.vue'
import { useAuthDialog } from '../composables/auth/useAuthDialog'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useMessageCenter } from '../composables/messaging/useMessageCenter'
import { useSeo } from '../composables/ui/useSeo'
import { safeUrl } from '../composables/ui/useSafeUrl'

type CenterTab = 'chats' | 'system' | 'interactions'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { isAuthenticated, currentUser } = useAuthSession()
const { openAuthDialog } = useAuthDialog()
const center = useMessageCenter()

useSeo({
  title: () => t('seo.messages.title'),
  robots: 'noindex,follow'
})

// 跨页面进入 /messages 时清掉模块级残留的活跃会话（用户从其他页面回到这里时
// 默认应停在会话列表，让用户根据回复优先级手动选）。
//
// 这一步必须在 setup 同步阶段执行，绝不能放在 onMounted 里。原因：onMounted
// 在浏览器里和 watch(isAuthenticated, immediate) handler 之间的 microtask 时序
// 不可控——如果 onMounted 落在 consumeWithQuery 末尾的 router.replace 之后
// （把 ?with= 清掉了），它读到的 query.with 是 undefined，但 activeOtherUserId
// 已经被 openConversation 写成 deep-link 的目标 id，于是把刚打开的会话误关掉。
// 体感正是用户截图里看到的「会话列表里有 User_Exist 但没高亮、聊天面板是
// 空 placeholder」。setup 同步阶段读 query 一定先于任何 await/onMounted/watch
// handler 让出，是干净的。
{
  const raw = (route.query as Record<string, string | string[] | undefined>).with
  const value = Array.isArray(raw) ? raw[0] : raw
  if (!value && center.activeOtherUserId.value !== null) {
    center.closeConversation()
  }
}

const activeTab = ref<CenterTab>('chats')
const draft = ref('')
const messageScroll = ref<HTMLDivElement | null>(null)
const showChatOnMobile = ref(false)
// Telegram 风格的发送动效：按下发送键时把按钮设为 burst，CSS 关键帧播完自动复位。
const sendBurst = ref(false)

const myId = computed(() => Number(currentUser.value?.id ?? 0))

const activeConversation = computed(() => {
  const id = center.activeOtherUserId.value
  if (id === null) return null
  return center.conversations.value.find((c) => c.otherUserId === id) ?? null
})

const activeMessages = computed(() => center.activeMessages.value)

const tabs: { key: CenterTab; labelKey: string; icon: string }[] = [
  { key: 'chats', labelKey: 'messages.tabs.chats', icon: 'i-lucide-message-circle' },
  { key: 'system', labelKey: 'messages.tabs.system', icon: 'i-lucide-megaphone' },
  { key: 'interactions', labelKey: 'messages.tabs.interactions', icon: 'i-lucide-heart' }
]

function formatTime(iso: string | null | undefined): string {
  if (!iso) return ''
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return ''
  const date = new Date(ts)
  const now = new Date()
  const sameDay = date.toDateString() === now.toDateString()
  if (sameDay) {
    const hh = String(date.getHours()).padStart(2, '0')
    const mm = String(date.getMinutes()).padStart(2, '0')
    return `${hh}:${mm}`
  }
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${m}-${d}`
}

async function selectConversation(otherUserId: number) {
  // showChatOnMobile 必须先于 await：openConversation 内部要 await fetchHistory，
  // 期间 ref 不会更新；如果放在 await 之后，mobile 端在整个 history 加载期间停在
  // 会话列表，体感"deep-link 把会话创建了但没自动进入私信"。再点一次时
  // openConversation 同 id 短路，showChatOnMobile 立即生效——这就是为什么手动点一下
  // 反而能进去。把它提前到 await 之前就让 deep-link 入口和手动点击体验一致。
  showChatOnMobile.value = true
  await center.openConversation(otherUserId)
  pinScrollToBottom()
}

/**
 * 处理 `?with=<otherUserId>&name=<displayName>` 这种深链入口（来自作者卡片"私信"按钮等）。
 * - 把临时占位会话塞进列表（如果还没有），保证 UI 立刻有得选
 * - 自动 openConversation，触发 history 加载 + ack
 * - 处理完把 query 清掉，避免刷新页面再次重复触发
 */
async function consumeWithQuery() {
  const raw = (route.query as Record<string, string | string[] | undefined>).with
  const value = Array.isArray(raw) ? raw[0] : raw
  if (!value) return
  const otherUserId = Number(value)
  if (!Number.isFinite(otherUserId) || otherUserId <= 0) return
  if (otherUserId === myId.value) return // 不允许给自己发消息

  const nameRaw = (route.query as Record<string, string | string[] | undefined>).name
  const displayName = Array.isArray(nameRaw) ? nameRaw[0] : nameRaw

  center.seedConversation(otherUserId, displayName)
  activeTab.value = 'chats'
  await selectConversation(otherUserId)

  // 清掉 query，否则用户在消息中心里切换会话再刷新会被强行拉回这条
  void router.replace({ path: '/messages' })
}

function backToList() {
  showChatOnMobile.value = false
  center.closeConversation()
}

function scrollToBottom() {
  const el = messageScroll.value
  if (!el) return
  el.scrollTop = el.scrollHeight
}

/**
 * 进入会话时把滚动条钉到底部。
 *
 * 单次 nextTick + scrollTop 不够稳：
 *   - history 是 await 之后塞进 activeMessages 的，DOM 还没补上
 *   - TransitionGroup 的 enter 动画第一帧高度是 scale(0.96)，scrollHeight 偏小
 *   - 头像/图标字体是异步解析的，resolve 后气泡高度才稳定
 * 因此跨多帧反复对齐：每帧把 scrollTop 拉到底，直到容器高度连续两帧不再变化或重试 8 次，
 * 整体最多约 130ms，用户感知不到，但能 100% 覆盖上面三种情况。
 */
function pinScrollToBottom() {
  const el = messageScroll.value
  if (!el) return
  let attempts = 0
  let lastHeight = -1
  const tick = () => {
    const node = messageScroll.value
    if (!node) return
    node.scrollTop = node.scrollHeight
    if (node.scrollHeight === lastHeight) {
      // 高度稳了再多锁一帧，防止 TransitionGroup 末帧还在收尾
      if (attempts >= 1) return
    }
    lastHeight = node.scrollHeight
    attempts += 1
    if (attempts < 8) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

function triggerSendBurst() {
  // 用 ref 当一次性触发器：true → 下一帧加 class → 200ms 后还原。
  // 不用单纯 CSS :active 是因为按钮按下立刻 disable（draft 清空），:active 来不及播。
  sendBurst.value = false
  void nextTick(() => {
    sendBurst.value = true
    if (burstTimer != null) window.clearTimeout(burstTimer)
    burstTimer = window.setTimeout(() => {
      sendBurst.value = false
      burstTimer = null
    }, 260)
  })
}

let burstTimer: number | null = null
onBeforeUnmount(() => {
  if (burstTimer != null) {
    window.clearTimeout(burstTimer)
    burstTimer = null
  }
})

function onSubmit(e: Event) {
  e.preventDefault()
  const text = draft.value.trim()
  if (!text) return
  try {
    center.sendMessage(text)
    draft.value = ''
    triggerSendBurst()
  } catch (err) {
    // 未连接时给个 console 提示，UI 通过 connected 状态指示即可
    if (typeof console !== 'undefined') console.warn('[Messages] sendMessage failed', err)
  }
}

watch(activeMessages, async () => {
  await nextTick()
  scrollToBottom()
})

watch(
  isAuthenticated,
  async (authed) => {
    if (authed) {
      await center.ensureReady()
      await consumeWithQuery()
    }
  },
  { immediate: true }
)

// 已登录用户在消息中心已打开时再次点击"私信"按钮：query 会变，但 isAuthenticated 不变；
// 单独 watch route.query.with 兜住这种"页面内 deep-link"的情况。
watch(
  () => (route.query as Record<string, string | string[] | undefined>).with,
  async (next) => {
    if (next && isAuthenticated.value) {
      await consumeWithQuery()
    }
  }
)

onMounted(() => {
  // 注意：不在这里再调一次 loadConversations / refreshUnreadTotal。
  // 上面的 watch(isAuthenticated, { immediate: true }) 已经通过 ensureReady() 跑过这两个请求，
  // 这里再发一次会和它并发：
  //   - 用户从作者卡片"私信"按钮跳进来（URL 带 ?with=N&name=...）时，consumeWithQuery
  //     先 seedConversation 塞一个临时占位项，然后再 await ensureReady 里的 loadConversations。
  //   - 如果 onMounted 里这条 loadConversations 比 seedConversation 晚一拍才返回，
  //     它会把整个 conversations 数组替换成后端列表（不含占位项），
  //     于是 activeConversation 计算属性找不到匹配，整个 chat 面板被 v-if="activeConversation" 整体隐藏。
  // 因此让 ensureReady 成为唯一的初次加载入口，避免并发覆盖。
  //
  // 「跨页面回到 /messages 默认停在会话列表」的逻辑已挪到 setup 同步阶段
  // （见文件顶部 const center = useMessageCenter() 之后那段）。放在 onMounted 会和
  // consumeWithQuery 末尾的 router.replace 时序冲突——onMounted 落在 replace 之后时
  // 读到的 query.with 是 undefined，把刚 deep-link 打开的会话误关掉。
})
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
      class="mx-auto mt-10 max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900"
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
                v-if="conv.otherUserAvatar"
                :src="safeUrl(conv.otherUserAvatar)"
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
            v-if="activeConversation.otherUserAvatar"
            :src="safeUrl(activeConversation.otherUserAvatar)"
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
          class="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-50 px-4 py-4 dark:bg-slate-950/40"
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
