<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n, useRoute } from '#imports'
import AppFooter from './AppFooter.vue'
import AppSidebar from './AppSidebar.vue'
import AppTopbar from './AppTopbar.vue'
import GlobalAnnouncement from './GlobalAnnouncement.vue'
import type { AppShellMode, NavigationGroup, WorkspaceBreadcrumbSegment } from '../../types/layout'
import { navigationGroups as defaultGroups } from '../../config/navigation'
import { useDialogFocusTrap } from '../../composables/ui/useDialogFocusTrap'
import {
  SIDEBAR_TRANSITION_END_EVENT,
  SIDEBAR_TRANSITION_START_EVENT,
  isSidebarTransitioning,
  useSidebarState
} from '../../composables/ui/useSidebarState'
import { provideFooterDock } from '../../composables/ui/useFooterDock'
import { provideScrollPadding } from '../../composables/ui/useScrollPadding'
import { prefersReducedMotion } from '../../composables/ui/useReducedMotion'
import { useThemeEditor } from '../../composables/theme/useThemeEditor'
import { useUserTheme } from '../../composables/theme/useUserTheme'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'
import { useMusicPlayer } from '../../composables/music/useMusicPlayer'

const MascotCompanion = defineAsyncComponent(() => import('../mascot/MascotCompanion.vue'))
const MiniPlayerBar = defineAsyncComponent(() => import('./MiniPlayerBar.vue'))
const ThemeEditorPanel = defineAsyncComponent(() => import('../theme/ThemeEditorPanel.vue'))

/**
 * 全站布局外壳，组合导航、顶栏、主内容及页脚。
 *
 * 各布局注入模式、导航和品牌，共用侧栏折叠与移动端抽屉交互。
 */
const props = defineProps<{
  navigationGroups?: NavigationGroup[]
  brandLabelKey?: string
  /** 侧栏待办角标计数（`NavigationItem.badgeKey` → 数量），由各 layout 注入。 */
  navigationBadges?: Record<string, number>
  /** 顶栏工作区面包屑，由后台或商户 layout 注入，避免公共壳静态引入后台导航。 */
  breadcrumbs?: WorkspaceBreadcrumbSegment[]
  /** Shell mode controls the topbar without changing shared shell behavior. */
  mode?: AppShellMode
}>()

const shellMode = computed(() => props.mode ?? 'public')
const { t } = useI18n()
const route = useRoute()

const { isCollapsed } = useSidebarState()
const isMobileSidebarOpen = ref(false)
const isMobileSidebarMounted = ref(false)
const mobileSidebarOpenKeys = reactive(new Set<string>())
const mobileDrawerElement = ref<HTMLElement | null>(null)
const contentElement = ref<HTMLElement | null>(null)
const footerDock = ref<HTMLElement | null>(null)
const footerActions = ref<HTMLElement | null>(null)
const mobileFooterHost = ref<HTMLElement | null>(null)
const {
  mobile: isMobileViewport,
  hasActions: footerHasActions,
  hidden: footerHidden,
  height: footerHeight,
  reveal: revealFooter
} = provideFooterDock(contentElement, footerDock, footerActions)
// <main> 内新增吸顶栏或固定浮层时请调用 useScrollPaddingOffset() 注册高度，避免键盘焦点被遮挡（WCAG 2.2 SC 2.4.11）。
const {
  topOffset: scrollPaddingTopOffset,
  bottomOffset: scrollPaddingBottomOffset
} = provideScrollPadding()

// 私信页在主区内使用 100% 视口高度的会话双栏布局，移动端不在会话窗底部追加静态页脚。
const isFullViewportMainRoute = computed(() =>
  route.path === '/messages' || route.path.startsWith('/messages/'))
const mobileFooterTarget = computed(() =>
  isMobileViewport.value && !isFullViewportMainRoute.value ? mobileFooterHost.value : null)

// 前台侧栏进站时收不收起，听用户主题的；之后手动开合只在这次浏览里算数，主题改了（编辑时）就跟着改
const theme = useUserTheme()
if (shellMode.value === 'public') {
  watch(() => theme.settings.value.sidebar.collapsed, (collapsed) => { isCollapsed.value = collapsed }, { immediate: true })
}

const SIDEBAR_EXPANDED_WIDTH = '16.5rem'
const SIDEBAR_COLLAPSED_WIDTH = '5.25rem'

/**
 * 注册 --sidebar-width 为 <length> 类型后浏览器才能对它做连续插值，
 * 下方 scoped 样式里的 transition 才是平滑动画；未注册的自定义属性只能离散跳变
 * （这也是旧实现放弃 CSS 过渡改用 GSAP 的原因）。
 * 注意 initialValue 必须是“计算独立”的值：rem 依赖根字号，会被浏览器拒绝，
 * 所以用 px（264px = 16.5rem @16px 根字号）；它只是未设置时的兜底，
 * 实际值始终由上方绑定以内联样式写入。HMR 重载模块会重复注册，抛错忽略即可。
 */
if (import.meta.client) {
  try {
    CSS.registerProperty({
      name: '--sidebar-width',
      syntax: '<length>',
      inherits: true,
      initialValue: '264px'
    })
  } catch {
    // already registered
  }
}

/**
 * `--sidebar-width` 必须走 Vue 绑定而非静态 style + GSAP 改写：
 * 静态属性会在任意一次重渲染（如路由切换换掉 slot 内容）时被 patchStyle
 * 重新应用，把折叠宽度覆盖回展开值，造成“列宽展开、内容折叠”的错位。
 * 绑定值始终与 isCollapsed 一致，配合下方 @property 注册做平滑过渡。
 */
const sidebarWidthStyle = computed(() => ({
  '--sidebar-width': isCollapsed.value ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_EXPANDED_WIDTH,
  '--footer-dock-height': `${footerHeight.value}px`,
  '--footer-dock-visible-height': footerHidden.value ? '0px' : `${footerHeight.value}px`,
  '--scroll-padding-top-offset': scrollPaddingTopOffset.value,
  '--scroll-padding-bottom-offset': scrollPaddingBottomOffset.value
}))

const shellElement = ref<HTMLElement | null>(null)
let sidebarTransitionTimer: ReturnType<typeof setTimeout> | null = null
let sidebarCulledElements: HTMLElement[] = []

function clearSidebarCulledElements() {
  for (const el of sidebarCulledElements) {
    delete el.dataset.sidebarCulled
  }
  sidebarCulledElements = []
}

function cullOffscreenCardsForSidebarTransition() {
  clearSidebarCulledElements()
  const vh = window.innerHeight || 1080
  const candidates = document.querySelectorAll<HTMLElement>('[data-masonry-cell].is-primed, .content-card-grid > *')
  const toCull: HTMLElement[] = []
  for (const el of candidates) {
    const rect = el.getBoundingClientRect()
    if (rect.bottom < -320 || rect.top > vh + 320) {
      toCull.push(el)
    }
  }
  for (const el of toCull) {
    el.dataset.sidebarCulled = 'true'
  }
  sidebarCulledElements = toCull
}

function finishSidebarTransition() {
  if (sidebarTransitionTimer !== null) {
    clearTimeout(sidebarTransitionTimer)
    sidebarTransitionTimer = null
  }
  clearSidebarCulledElements()
  if (isSidebarTransitioning()) {
    delete document.documentElement.dataset.sidebarTransitioning
    window.dispatchEvent(new CustomEvent(SIDEBAR_TRANSITION_END_EVENT))
  }
}

function handleShellTransitionEnd(event: TransitionEvent) {
  if (event.target === shellElement.value && event.propertyName === '--sidebar-width') {
    finishSidebarTransition()
  }
}

function toggleDesktopSidebar() {
  if (typeof document !== 'undefined' && !isMobileViewport.value) {
    const reduced = prefersReducedMotion()
    if (!reduced) {
      cullOffscreenCardsForSidebarTransition()
      document.documentElement.dataset.sidebarTransitioning = 'true'
      window.dispatchEvent(new CustomEvent(SIDEBAR_TRANSITION_START_EVENT))
      if (sidebarTransitionTimer !== null) clearTimeout(sidebarTransitionTimer)
      sidebarTransitionTimer = setTimeout(finishSidebarTransition, 360)
    }
  }
  isCollapsed.value = !isCollapsed.value
}

onBeforeUnmount(finishSidebarTransition)

/**
 * 功能模块开关 → 导航显隐。
 *
 * 公开侧栏的内容项 key 对应一个站点设置模块开关；管理后台的 key 不在此映射中，
 * 会原样保留（不受影响）。模块被关闭时该项隐藏，整组项全空时整组隐藏。
 */
const siteSettings = useSiteSettings()
const navItemModuleMap: Record<string, string> = {
  video: 'video',
  music: 'music',
  gallery: 'gallery',
  literature: 'literature',
  games: 'games',
  discussions: 'community',
  market: 'market'
}

const visibleNavigationGroups = computed<NavigationGroup[]>(() => {
  // 默认 / 公开 layout 不传 navigationGroups，此时以前台默认导航为基准做过滤；
  // 否则（如 admin layout 传入管理导航）按传入集过滤。这样模块开关对两种 layout 都生效。
  const groups = props.navigationGroups ?? defaultGroups
  return groups
    .map(group => ({
      ...group,
      items: group.items.filter((item) => {
        const moduleKey = navItemModuleMap[item.key]
        return !moduleKey || siteSettings.isModuleEnabled(moduleKey)
      })
    }))
    .filter(group => group.items.length > 0)
})

onMounted(() => {
  void siteSettings.ensureLoaded()
})

// 从手机侧栏的用户菜单打开主题编辑器：侧栏抽屉一并收起
const themeEditor = useThemeEditor()
const { authDialog } = useAuthDialog()
const musicPlayer = useMusicPlayer()
const miniPlayerMounted = ref(false)
watch(themeEditor.open, (open) => { if (open) closeMobileSidebar() })
watch(authDialog, ({ open }) => { if (open) closeMobileSidebar() })
watch(
  () => Boolean(musicPlayer.meta.value) && musicPlayer.queue.value.length > 0,
  (hasQueuedTrack) => {
    if (hasQueuedTrack) miniPlayerMounted.value = true
  },
  { immediate: true }
)

const MOBILE_SIDEBAR_DRAWER_ID = 'mobile-sidebar-drawer'
const MOBILE_DRAWER_UNMOUNT_FALLBACK_MS = 260
let mobileDrawerUnmountTimer: ReturnType<typeof setTimeout> | null = null

function clearMobileDrawerUnmountTimer() {
  if (mobileDrawerUnmountTimer !== null) {
    clearTimeout(mobileDrawerUnmountTimer)
    mobileDrawerUnmountTimer = null
  }
}

function finishMobileDrawerClose() {
  clearMobileDrawerUnmountTimer()
  if (!isMobileSidebarOpen.value) {
    isMobileSidebarMounted.value = false
  }
}

function openMobileSidebar() {
  clearMobileDrawerUnmountTimer()
  isMobileSidebarMounted.value = true
  isMobileSidebarOpen.value = true
}

function toggleMobileSidebar() {
  if (isMobileSidebarOpen.value) {
    closeMobileSidebar()
    return
  }
  openMobileSidebar()
}

function closeMobileSidebar() {
  if (!isMobileSidebarOpen.value) return
  isMobileSidebarOpen.value = false
  if (!isMobileSidebarMounted.value) return
  if (prefersReducedMotion()) {
    finishMobileDrawerClose()
    return
  }
  clearMobileDrawerUnmountTimer()
  mobileDrawerUnmountTimer = setTimeout(finishMobileDrawerClose, MOBILE_DRAWER_UNMOUNT_FALLBACK_MS)
}

function handleMobileDrawerTransitionEnd(event: TransitionEvent) {
  if (
    event.target === mobileDrawerElement.value
    && event.propertyName === 'transform'
    && !isMobileSidebarOpen.value
  ) {
    finishMobileDrawerClose()
  }
}

onBeforeUnmount(clearMobileDrawerUnmountTimer)

const { handleKeydown: handleMobileDrawerKeydown } = useDialogFocusTrap({
  open: isMobileSidebarOpen,
  container: mobileDrawerElement,
  onClose: closeMobileSidebar,
  shouldRestoreFocus: () => !themeEditor.open.value && !authDialog.value.open
})

function skipToMainContent(event: MouseEvent) {
  event.preventDefault()
  contentElement.value?.focus({ preventScroll: false })
  contentElement.value?.scrollIntoView?.({ block: 'start' })
}
</script>

<template>
  <div
    ref="shellElement"
    data-testid="app-shell"
    :data-layout-scope="shellMode === 'public' ? 'default' : shellMode"
    :style="sidebarWidthStyle"
    :data-sidebar-collapsed="String(isCollapsed)"
    :class="[
      'app-shell relative flex h-screen flex-col overflow-hidden bg-[var(--md-sys-color-surface-container-low)] text-slate-950 dark:text-slate-100',
      'lg:grid',
      'lg:grid-cols-[var(--sidebar-width)_minmax(0,1fr)]',
      'lg:grid-rows-[auto_minmax(0,1fr)]'
    ]"
    @keydown.tab="revealFooter"
    @transitionend="handleShellTransitionEnd"
  >
    <a
      href="#main-content"
      data-testid="skip-to-main"
      class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:inline-flex focus:items-center focus:rounded-xl focus:bg-[var(--md-sys-color-primary)] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-[var(--md-sys-color-on-primary)] focus:shadow-lg focus:outline-2 focus:outline-offset-2 focus:outline-[var(--md-sys-color-on-surface)]"
      @click="skipToMainContent"
    >
      {{ t('nav.skipToMain') }}
    </a>
    <div data-testid="global-announcement-region" class="shrink-0 lg:col-span-2">
      <GlobalAnnouncement v-if="shellMode !== 'admin'" />
    </div>
    <div data-testid="desktop-sidebar-region" class="relative z-50 hidden h-full min-h-0 lg:block">
      <AppSidebar
        :collapsed="isCollapsed"
        :groups="visibleNavigationGroups"
        :brand-label-key="brandLabelKey"
        :badges="navigationBadges"
        :mode="shellMode"
        @toggle-collapse="toggleDesktopSidebar"
      />
    </div>
    <div
      v-if="isMobileSidebarOpen"
      data-testid="mobile-sidebar-backdrop"
      class="fixed inset-0 z-40 bg-slate-950/40 dark:bg-black/60 lg:hidden"
      @click="closeMobileSidebar"
    />
    <div
      :id="MOBILE_SIDEBAR_DRAWER_ID"
      ref="mobileDrawerElement"
      data-testid="mobile-sidebar-drawer"
      :data-open="String(isMobileSidebarOpen)"
      :inert="!isMobileSidebarOpen"
      :role="isMobileSidebarOpen ? 'dialog' : undefined"
      :aria-modal="isMobileSidebarOpen ? 'true' : undefined"
      :aria-label="isMobileSidebarOpen ? t('nav.mobileDrawerLabel') : undefined"
      tabindex="-1"
      :class="[
        'fixed inset-y-0 left-0 z-50 h-full min-h-0 w-64 transition-transform duration-200 focus:outline-none max-lg:shadow-2xl lg:hidden',
        isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
      ]"
      @keydown="handleMobileDrawerKeydown"
      @transitionend="handleMobileDrawerTransitionEnd"
    >
      <AppSidebar
        v-if="isMobileSidebarMounted"
        :collapsed="false"
        :groups="visibleNavigationGroups"
        :brand-label-key="brandLabelKey"
        :badges="navigationBadges"
        :mode="shellMode"
        :open-keys="mobileSidebarOpenKeys"
        @toggle-collapse="closeMobileSidebar"
        @navigate="closeMobileSidebar"
      />
    </div>
    <div data-testid="app-frame" class="app-frame relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden lg:h-full">
      <AppTopbar
        :mode="shellMode"
        :breadcrumbs="breadcrumbs"
        :mobile-sidebar-open="isMobileSidebarOpen"
        :mobile-sidebar-id="MOBILE_SIDEBAR_DRAWER_ID"
        @toggle-mobile-sidebar="toggleMobileSidebar"
      />
      <main
        id="main-content"
        ref="contentElement"
        data-testid="app-content"
        tabindex="-1"
        :class="[
          'app-content min-h-0 min-w-0 flex-1 overflow-auto overscroll-y-contain bg-[var(--md-sys-color-surface)] p-4 focus:outline-none sm:p-5 lg:rounded-tl-2xl lg:px-8',
          shellMode !== 'admin' ? 'lg:rounded-bl-2xl' : ''
        ]"
      >
        <slot />
        <div
          v-if="shellMode !== 'admin' && !isFullViewportMainRoute"
          ref="mobileFooterHost"
          data-testid="mobile-footer-host"
          class="-mx-4 -mb-4 mt-8 sm:-mx-5 sm:-mb-5 lg:hidden"
        />
      </main>
      <!-- 全局迷你播放条按页脚可见高度避让；管理后台保持纯净工作区，不挂载前台娱乐浮层 -->
      <ClientOnly>
        <MascotCompanion v-if="shellMode !== 'admin' && siteSettings.isModuleEnabled('mascot')" />
        <MiniPlayerBar v-if="shellMode !== 'admin' && miniPlayerMounted" />
        <!-- 主题编辑器：仅在用户实际唤起编辑或存在草稿且模块启用时按需加载挂载 -->
        <ThemeEditorPanel v-if="shellMode !== 'admin' && shellMode !== 'merchant' && siteSettings.isModuleEnabled('userTheme') && (themeEditor.open.value || Boolean(themeEditor.draft.value))" />
      </ClientOnly>
      <div
        v-if="shellMode !== 'admin'"
        ref="footerDock"
        data-testid="app-footer-dock"
        class="app-footer-dock"
        :data-has-actions="String(footerHasActions)"
        :data-hidden="footerHidden"
        :inert="footerHidden"
      >
        <div ref="footerActions" data-testid="footer-actions" class="footer-actions lg:hidden" />
        <Teleport
          v-if="!(isMobileViewport && isFullViewportMainRoute)"
          :to="mobileFooterTarget ?? 'body'"
          :disabled="!mobileFooterTarget"
        >
          <AppFooter :class="{ 'max-lg:hidden': !mobileFooterTarget }" />
        </Teleport>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Animate the registered width property with the same timing as sidebar contents. */
.app-shell {
  transition: --sidebar-width 300ms var(--md-motion-emphasized);
}
/* New sticky bars inside <main> should register via useScrollPaddingOffset() so scroll-padding stays in sync. */
.app-content {
  scroll-padding-top: var(--scroll-padding-top-offset, 0px);
  scroll-padding-bottom: var(--scroll-padding-bottom-offset, 0px);
}
.app-footer-dock {
  flex-shrink: 0;
  background: var(--md-sys-color-surface-container-low);
}
.footer-actions:empty { display: none; }
@media (min-width: 1024px) {
  .app-content {
    padding-bottom: calc(1.25rem + var(--scroll-padding-bottom-offset, 0px));
  }
}
@media (max-width: 1023px) {
  .app-shell {
    height: 100vh;
    height: 100dvh;
  }
  .app-content {
    padding-bottom: calc(var(--footer-dock-height) + var(--scroll-padding-bottom-offset, 0px) + 1rem);
    scroll-padding-bottom: calc(var(--footer-dock-height) + var(--scroll-padding-bottom-offset, 0px) + 1rem);
  }
  .app-footer-dock {
    position: absolute;
    inset: auto 0 0;
    z-index: 30;
    will-change: transform;
    -webkit-backface-visibility: hidden;
    backface-visibility: hidden;
    transition: transform 180ms ease;
  }
  .app-footer-dock[data-has-actions="true"] {
    padding-bottom: env(safe-area-inset-bottom);
    border-top: 1px solid var(--md-sys-color-outline-variant);
  }
  .app-footer-dock[data-has-actions="false"] {
    pointer-events: none;
  }
  .app-footer-dock[data-hidden="true"] { transform: translateY(100%); }
}
@media (min-width: 640px) and (max-width: 1023px) {
  .app-content {
    padding-bottom: calc(var(--footer-dock-height) + var(--scroll-padding-bottom-offset, 0px) + 1.25rem);
    scroll-padding-bottom: calc(var(--footer-dock-height) + var(--scroll-padding-bottom-offset, 0px) + 1.25rem);
  }
}

@media (prefers-reduced-motion: reduce) {
  .app-shell, .app-footer-dock {
    transition: none;
  }
}
</style>
