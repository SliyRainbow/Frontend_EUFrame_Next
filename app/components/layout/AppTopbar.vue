<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { preloadRouteComponents, useI18n, useRoute, useRouter } from '#imports'
import CheckInPopover from './CheckInPopover.vue'
import IconButton from '../ui/IconButton.vue'
import { resolveAdminBreadcrumbs } from '../../config/adminNavigation'
import { resolveMerchantBreadcrumbs } from '../../config/merchantNavigation'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useMerchantWorkspace } from '../../composables/commerce/useMerchantWorkspace'
import { useMessageCenter } from '../../composables/message/useMessageCenter'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useUserTheme } from '../../composables/theme/useUserTheme'
import { showsTopbarAction, type TopbarAction } from '../../features/theme/model/layout'
import type { AppShellMode } from '../../types/layout'

const TopbarSearch = defineAsyncComponent(() => import('./TopbarSearch.vue'))
const AdminCommandPalette = defineAsyncComponent(() => import('./AdminCommandPalette.vue'))

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { isAuthenticated, isAdministrator } = useAuthSession()
const { totalUnread, hasAnyUnread, connected, refreshUnreadTotal } = useMessageCenter()
const siteSettings = useSiteSettings()

const props = withDefaults(defineProps<{
  mode?: AppShellMode
  mobileSidebarOpen?: boolean
  mobileSidebarId?: string
}>(), {
  mode: 'public',
  mobileSidebarOpen: false,
  mobileSidebarId: 'mobile-sidebar-drawer'
})

const mode = computed(() => props.mode ?? 'public')
const isAdmin = computed(() => mode.value === 'admin')
const isMerchant = computed(() => mode.value === 'merchant')
const isWorkspaceCommandMode = computed(() => isAdmin.value || isMerchant.value)
const merchant = props.mode === 'merchant' ? useMerchantWorkspace() : null
const workspaceBreadcrumbs = computed(() => {
  if (isAdmin.value) return resolveAdminBreadcrumbs(route.fullPath || route.path, isAdministrator.value)
  if (isMerchant.value) return resolveMerchantBreadcrumbs(route.path)
  return []
})

/** 前台顶栏上的快捷按钮，用户可以在主题里藏起来；后台、商户、创作者的顶栏不跟主题走。 */
const theme = useUserTheme()
function shows(action: TopbarAction): boolean {
  return mode.value !== 'public' || showsTopbarAction(theme.settings.value.topbar, action)
}

/**
 * 公开模式在顶栏左侧提供内容搜索，管理后台与商户中心在顶栏右侧提供命令面板浮窗触发器；创作者工作台保持自身业务入口。
 */
const showsPublicSearch = computed(() =>
  mode.value === 'public' && siteSettings.isModuleEnabled('search'))
const showsSearch = computed(() => showsPublicSearch.value || isWorkspaceCommandMode.value)
const hasAnyCreationModule = computed(() =>
  ['video', 'music', 'gallery', 'literature', 'games', 'community'].some(key => siteSettings.isModuleEnabled(key)))

const emit = defineEmits<{
  toggleMobileSidebar: []
}>()

const searchRef = ref<{ open: () => void | Promise<void> } | null>(null)
const pendingSearchOpen = ref(false)
const adminPaletteRef = ref<{ open: () => void | Promise<void> } | null>(null)
const pendingPaletteOpen = ref(false)

watch(searchRef, (search) => {
  if (search && pendingSearchOpen.value) {
    pendingSearchOpen.value = false
    void search.open()
  }
})

watch(adminPaletteRef, (palette) => {
  if (palette && pendingPaletteOpen.value) {
    pendingPaletteOpen.value = false
    void palette.open()
  }
})

function openMobileSearch() {
  if (isWorkspaceCommandMode.value) {
    if (adminPaletteRef.value) {
      void adminPaletteRef.value.open()
    } else {
      pendingPaletteOpen.value = true
    }
    return
  }
  if (searchRef.value) {
    void searchRef.value.open()
  } else {
    pendingSearchOpen.value = true
  }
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

// 兜底轮询：仅在已登录、实时消息通道未连接且标签页可见时每隔 60s 执行 REST 兜底同步；
// 实时 WebSocket 已连接、未登录游客与后台隐藏标签页均保持零定时器开销。
let pollTimer: ReturnType<typeof setInterval> | null = null
function shouldPoll(): boolean {
  return (
    typeof window !== 'undefined'
    && isAuthenticated.value
    && !connected.value
    && (typeof document === 'undefined' || document.visibilityState !== 'hidden')
  )
}
function startPolling() {
  if (pollTimer || !shouldPoll()) return
  pollTimer = setInterval(() => {
    if (shouldPoll()) {
      void refreshUnreadTotal()
    } else {
      stopPolling()
    }
  }, 60_000)
}
function stopPolling() {
  if (!pollTimer) return
  clearInterval(pollTimer)
  pollTimer = null
}

let mounted = false
function syncPolling() {
  if (!mounted) return
  if (shouldPoll()) startPolling()
  else stopPolling()
}
function handleVisibilityChange() {
  if (!mounted) return
  if (document.visibilityState === 'hidden') {
    stopPolling()
    return
  }
  if (shouldPoll()) {
    void refreshUnreadTotal()
    startPolling()
  }
}

watch([isAuthenticated, connected], () => {
  syncPolling()
})

onMounted(() => {
  mounted = true
  syncPolling()
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange)
  }
})
onBeforeUnmount(() => {
  mounted = false
  stopPolling()
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  }
})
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
    class="relative z-[35] flex h-16 shrink-0 items-center gap-3 max-[389px]:gap-1.5 max-[359px]:gap-1 bg-[var(--md-sys-color-surface-container-low)] px-4 max-[389px]:px-2.5 max-[359px]:px-2 sm:gap-4 sm:px-5 lg:px-8"
  >
    <IconButton
      data-testid="topbar-mobile-menu"
      variant="standard"
      icon="i-lucide-menu"
      class="shrink-0 lg:hidden"
      :label="t('common.menu')"
      :aria-expanded="props.mobileSidebarOpen"
      :aria-controls="props.mobileSidebarId"
      @click="emit('toggleMobileSidebar')"
    />
    <nav
      v-if="isWorkspaceCommandMode && workspaceBreadcrumbs.length"
      :data-testid="isMerchant ? 'merchant-topbar-breadcrumbs' : 'admin-topbar-breadcrumbs'"
      :aria-label="t(isMerchant ? 'merchant.nav.breadcrumbLabel' : 'admin.nav.breadcrumbLabel')"
      class="flex min-w-0 items-center gap-1.5 text-sm"
    >
      <template v-for="(crumb, index) in workspaceBreadcrumbs" :key="`${index}-${crumb.key}`">
        <UIcon
          v-if="index > 0"
          name="i-lucide-chevron-right"
          class="hidden size-3.5 shrink-0 text-[var(--md-sys-color-outline)] sm:block"
        />
        <NuxtLink
          v-if="crumb.to && index < workspaceBreadcrumbs.length - 1"
          :to="crumb.to"
          class="hidden truncate rounded-lg px-2 py-1 text-[13px] font-medium text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)] sm:inline"
        >
          {{ t(crumb.labelKey) }}
        </NuxtLink>
        <span
          v-else
          :class="[
            'truncate px-1 text-[13px]',
            index === workspaceBreadcrumbs.length - 1
              ? 'font-semibold text-[var(--md-sys-color-on-surface)]'
              : 'hidden font-medium text-[var(--md-sys-color-on-surface-variant)] sm:inline'
          ]"
        >
          {{ t(crumb.labelKey) }}
        </span>
      </template>
    </nav>
    <TopbarSearch v-if="showsPublicSearch" ref="searchRef" />

    <div class="ml-auto flex shrink-0 items-center gap-1 sm:gap-2.5">
      <AdminCommandPalette
        v-if="isWorkspaceCommandMode"
        ref="adminPaletteRef"
        :scope="isMerchant ? 'merchant' : 'admin'"
      />
      <span
        v-if="isAdmin"
        data-testid="admin-role-badge"
        class="hidden h-9 items-center gap-1.5 rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] px-3 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] sm:inline-flex"
      >
        <UIcon
          :name="isAdministrator ? 'i-lucide-shield-check' : 'i-lucide-user-check'"
          class="size-3.5 text-[var(--md-sys-color-primary)]"
        />
        {{ t(isAdministrator ? 'admin.roles.administrator' : 'admin.roles.editor') }}
      </span>
      <span
        v-else-if="isMerchant && merchant?.workspace.value"
        data-testid="merchant-shop-badge"
        class="hidden h-9 max-w-44 items-center gap-1.5 rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] px-3 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] sm:inline-flex"
      >
        <UIcon
          name="i-lucide-store"
          class="size-3.5 shrink-0 text-[var(--md-sys-color-primary)]"
        />
        <span class="truncate">{{ merchant.workspace.value.displayName }}</span>
      </span>
      <md-icon-button
        v-if="showsSearch"
        data-testid="topbar-mobile-search"
        type="button"
        class="shrink-0 sm:hidden"
        :aria-label="t(isMerchant ? 'topbar.merchantCommandTitle' : isAdmin ? 'topbar.adminCommandTitle' : 'topbar.searchPlaceholder')"
        @click="openMobileSearch"
      >
        <UIcon name="i-lucide-search" class="size-5" />
      </md-icon-button>
      <CheckInPopover v-if="mode === 'public' && siteSettings.isModuleEnabled('checkin') && shows('check-in')" />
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
          v-if="hasAnyUnread"
          data-testid="notification-badge"
          class="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--md-sys-color-error)] px-1 text-[10px] font-bold leading-none text-[var(--md-sys-color-on-error)] ring-2 ring-[var(--md-sys-color-surface-container-low)]"
        >
          {{ totalUnread > 99 ? '99+' : totalUnread }}
        </span>
      </md-icon-button>
      <md-filled-button
        v-if="mode === 'public' && hasAnyCreationModule && shows('upload')"
        data-testid="upload-button"
        type="button"
        :aria-label="t('topbar.upload')"
        class="shrink-0"
        @pointerenter="prefetchRoute('/creator')"
        @focus="prefetchRoute('/creator')"
        @click="goCreator"
      >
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
