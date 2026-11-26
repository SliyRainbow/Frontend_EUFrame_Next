<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { preloadRouteComponents, useI18n, useRouter } from '#imports'
import CheckInPopover from './CheckInPopover.vue'
import TopbarSearch from './TopbarSearch.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useMessageCenter } from '../../composables/messaging/useMessageCenter'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useUserTheme } from '../../composables/theme/useUserTheme'
import { showsTopbarAction, type TopbarAction } from '../../features/theme/model/theme-layout'
import type { AppShellMode } from '../../types/layout'

const { t } = useI18n()
const router = useRouter()
const { isAuthenticated } = useAuthSession()
const { unreadTotal, hasUnread, refreshUnreadTotal } = useMessageCenter()
const siteSettings = useSiteSettings()

const props = defineProps<{
  mode?: AppShellMode
}>()

const mode = computed(() => props.mode ?? 'public')
const isAdmin = computed(() => mode.value === 'admin')

/** 前台顶栏上的快捷按钮，用户可以在主题里藏起来；后台、商户、创作者的顶栏不跟主题走。 */
const theme = useUserTheme()
function shows(action: TopbarAction): boolean {
  return mode.value !== 'public' || showsTopbarAction(theme.settings.value.topbar, action)
}

/**
 * 公开模式提供内容搜索，管理模式提供设置搜索；工作台模式使用自身业务入口。
 */
const showsSearch = computed(() =>
  (mode.value === 'public' && siteSettings.isModuleEnabled('search')) || isAdmin.value)

const emit = defineEmits<{
  toggleMobileSidebar: []
}>()

const searchRef = ref<InstanceType<typeof TopbarSearch> | null>(null)

function openMobileSearch() {
  searchRef.value?.open()
}

function prefetchRoute(path: string) {
  void preloadRouteComponents(path).catch(() => {})
}

function goMessages() {
  void router.push('/messages')
}

function goCreator() {
  void router.push('/creator')
}

// 兜底轮询：当 STOMP 暂时连不上 / 重连还在排队时，靠 REST 把角标拉回来。
// 用一个长间隔（60s）保证不会增加额外负担；socket 一接通就由推送驱动，轮询只是兜底。
let pollTimer: ReturnType<typeof setInterval> | null = null
function startPolling() {
  if (pollTimer || typeof window === 'undefined') return
  pollTimer = setInterval(() => {
    if (isAuthenticated.value) void refreshUnreadTotal()
  }, 60_000)
}
function stopPolling() {
  if (!pollTimer) return
  clearInterval(pollTimer)
  pollTimer = null
}

// 登录/登出启停统一由 user-business-lifecycle.client.ts 管理；顶栏只保留 REST 兜底轮询。
onMounted(startPolling)
onBeforeUnmount(stopPolling)
</script>

<template>
  <!--
    顶栏要有自己的层级（relative z-[35]）。签到、搜索联想、消息、用户菜单这些小窗都长在顶栏里，往下伸进页面；
    主题开了整站背景时顶栏带 backdrop-filter，会自成一个层叠上下文，小窗的 z-50 只在顶栏里面算数——顶栏若没有层级，
    后面的页面内容（首页横幅、卡片、吸顶频道条）就会压在小窗上面。
    35 高过页面里最高的吸顶条（z-30），低过手机侧栏遮罩（z-40）、抽屉与桌面侧栏（z-50）和弹窗（z-[60] 起）。
  -->
  <header
    data-testid="app-topbar"
    class="relative z-[35] flex h-16 items-center gap-3 max-[389px]:gap-1.5 max-[359px]:gap-1 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] px-4 max-[389px]:px-2.5 max-[359px]:px-2 sm:gap-4 sm:px-5"
  >
    <md-icon-button
      data-testid="topbar-mobile-menu"
      type="button"
      class="shrink-0 lg:hidden"
      :aria-label="t('common.menu')"
      @click="emit('toggleMobileSidebar')"
    >
      <UIcon name="i-lucide-menu" class="size-5" />
    </md-icon-button>
    <TopbarSearch v-if="showsSearch" ref="searchRef" :admin="isAdmin" />

    <div class="ml-auto flex shrink-0 items-center gap-1 sm:gap-2.5">
      <md-icon-button
        v-if="showsSearch"
        data-testid="topbar-mobile-search"
        type="button"
        class="shrink-0 sm:hidden"
        :aria-label="t('topbar.searchPlaceholder')"
        @click="openMobileSearch"
      >
        <UIcon name="i-lucide-search" class="size-5" />
      </md-icon-button>
      <CheckInPopover v-if="mode === 'public' && shows('check-in')" />
      <!-- 购物车是全局入口：买家在任何页面都该能回到购物车，与消息通知同级 -->
      <md-icon-button
        v-if="mode === 'public' && siteSettings.isModuleEnabled('market') && shows('cart')"
        data-testid="topbar-cart"
        data-cart-animation-target
        type="button"
        class="shrink-0"
        :aria-label="t('topbar.cart')"
        @pointerenter="prefetchRoute('/market/cart')"
        @focus="prefetchRoute('/market/cart')"
        @click="router.push('/market/cart')"
      >
        <UIcon name="i-lucide-shopping-cart" class="size-5" />
      </md-icon-button>
      <md-icon-button
        v-if="shows('notifications')"
        data-testid="notification-button"
        type="button"
        class="relative inline-flex shrink-0"
        :aria-label="t('topbar.notifications')"
        @pointerenter="prefetchRoute('/messages')"
        @focus="prefetchRoute('/messages')"
        @click="goMessages"
      >
        <UIcon name="i-lucide-bell" class="size-5" />
        <span
          v-if="hasUnread"
          data-testid="notification-badge"
          class="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--md-sys-color-error)] px-1 text-[10px] font-bold leading-none text-[var(--md-sys-color-on-error)] ring-2 ring-[var(--md-sys-color-surface)]"
        >
          {{ unreadTotal > 99 ? '99+' : unreadTotal }}
        </span>
      </md-icon-button>
      <md-filled-button
        v-if="mode === 'public' && shows('upload')"
        data-testid="upload-button"
        type="button"
        :aria-label="t('topbar.upload')"
        class="shrink-0"
        @pointerenter="prefetchRoute('/creator')"
        @focus="prefetchRoute('/creator')"
        @click="goCreator"
      >
        <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- the Material Web custom element reads the native slot. -->
        <UIcon slot="icon" name="i-lucide-upload" class="size-5" />
        <span data-testid="upload-button-label" class="hidden md:inline">{{ t('topbar.upload') }}</span>
      </md-filled-button>
    </div>
  </header>
</template>

<style scoped>
@media (max-width: 767px) {
  /* 移动端投稿按钮隐藏文字仅留图标，收齐左右内边距使图标居中并释放顶栏横向空间 */
  [data-testid="upload-button"] {
    --md-filled-button-container-height: 36px;
    --md-filled-button-with-leading-icon-leading-space: 13px;
    --md-filled-button-with-leading-icon-trailing-space: 13px;
  }
}
</style>
