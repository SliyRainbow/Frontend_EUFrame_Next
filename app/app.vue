<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, onServerPrefetch, provide, ref, watch } from 'vue'
import { navigateTo, useHead, useI18n, useNuxtApp, useRoute, useRouter } from '#imports'
import ImageLightboxHost from './components/content/common/ImageLightboxHost.vue'
import CollectionPickerHost from './components/content/common/CollectionPickerHost.vue'
import SharePosterHost from './components/shared/SharePosterHost.vue'
import { onSiteSettingsChanged, useSiteSettings } from './composables/system/useSiteSettings'
import { evaluateRoutePolicy } from './features/system/model/sitePolicy'
import { applyPendingLayoutScroll } from './utils/layoutScroll'
import {
  animateCrossLayoutContentFallback,
  createSameLayoutPageTransition,
  isCrossLayoutNavigation,
  resolveRouteLayout,
  setupCrossLayoutViewTransition
} from './utils/routeTransition'
import { buildAuthLandingRoute, useAuthDialog } from './composables/auth/useAuthDialog'
import { useAuthDialogSync } from './composables/auth/useAuthDialogSync'
import { useAuthSession } from './composables/auth/useAuthSession'
import { useMusicPlayer } from './composables/music/useMusicPlayer'
import { useRecommendationCardFeedback } from './composables/recommendation/useRecommendationCardFeedback'
import { CONTENT_CARD_FEEDBACK } from './composables/recommendation/cardFeedbackContext'

const MusicImmersiveOverlay = defineAsyncComponent(() => import('./components/content/music/MusicImmersiveOverlay.vue'))
const AuthDialog = defineAsyncComponent(() => import('./components/auth/AuthDialog.vue'))

/**
 * 同 layout 路由替换沿用 GSAP 淡出/进入；跨 layout 时禁用内层页面过渡，
 * 只让 NuxtLayout 的全局 transition 替换 AppShell。
 *
 * 滚动目标由 router.options.ts 写入 buffer。同 layout 在新 page enter 前消费；
 * 跨 layout 等目标 AppShell 挂载后，按 data-layout-scope 只命中新壳的 app-content。
 */

const nuxtApp = useNuxtApp()
const { locale } = useI18n()
const route = useRoute()
const router = useRouter()
const siteSettings = useSiteSettings()
const { isAuthenticated, isAdministrator, bootRefreshPending } = useAuthSession()
const { authDialog, dismissedPath, openAuthDialog } = useAuthDialog()
const musicPlayer = useMusicPlayer()
const authDialogMounted = ref(false)
const musicImmersiveMounted = ref(false)
provide(CONTENT_CARD_FEEDBACK, { feedback: useRecommendationCardFeedback(), enabled: isAuthenticated })

if (import.meta.client) {
  useAuthDialogSync()
  watch(
    () => authDialog.value.open && !bootRefreshPending.value,
    (open) => {
      if (open) authDialogMounted.value = true
    },
    { immediate: true }
  )
  watch(
    () => musicPlayer.immersiveOpen.value && Boolean(musicPlayer.meta.value),
    (open) => {
      if (open) musicImmersiveMounted.value = true
    },
    { immediate: true }
  )
  watch(
    () => [siteSettings.settings.value, isAuthenticated.value, isAdministrator.value, route.fullPath] as const,
    ([settings, authed, admin]) => {
      if (!siteSettings.loaded.value) return
      const decision = evaluateRoutePolicy({
        path: route.path,
        fullPath: route.fullPath,
        redirectQuery: route.query.redirect,
        settings,
        isAuthenticated: authed,
        isAdministrator: admin
      })
      if (decision.action === 'redirect') {
        void navigateTo(decision.to, { replace: true })
      } else if (decision.action === 'auth') {
        if (route.path !== decision.landingPath) {
          void navigateTo(buildAuthLandingRoute(decision.redirect, decision.landingPath), { replace: true })
          return
        }
        if (authDialog.value.open || dismissedPath.value === route.fullPath) return
        openAuthDialog('login', { redirect: decision.redirect })
      }
    }
  )
}

// 保留 SSR 首屏的站点设置，同时让根组件 setup 始终保持同步。
// app.vue 顶层 await 会把整个客户端 hydration 挂在异步 setup 上；在挂载完成前，
// SSR 输出的 NuxtLink 只是普通 <a>，用户点击侧栏就会触发浏览器整页导航。
onServerPrefetch(() => siteSettings.ensureLoaded())
const favicon = computed(() => siteSettings.site.value.faviconUrl?.trim() || '/favicon.ico')
useHead({
  htmlAttrs: { lang: computed(() => locale.value || 'zh-CN') },
  titleTemplate: computed(() => `%s - ${siteSettings.site.value.siteName || 'EUFrame'}`),
  meta: [
    { name: 'description', content: computed(() => siteSettings.site.value.description || '') },
    { name: 'keywords', content: computed(() => siteSettings.site.value.keywords || '') }
  ],
  link: [{ rel: 'icon', href: favicon }]
})

const SETTINGS_REFRESH_THROTTLE_MS = 30_000
let lastSettingsRefreshAt = 0
let settingsRefreshTimer: ReturnType<typeof setTimeout> | null = null
let stopSettingsChanges: (() => void) | null = null
let stopBeforeNavigation: (() => void) | null = null
let stopAfterNavigation: (() => void) | null = null
let stopCrossLayoutTransition: (() => void) | null = null
let pendingScrollObserver: MutationObserver | null = null
let pendingScrollTimeout: ReturnType<typeof setTimeout> | null = null
const crossingLayout = ref(false)

function scheduleSettingsRefresh(immediate = false) {
  if (immediate) {
    if (settingsRefreshTimer) {
      clearTimeout(settingsRefreshTimer)
      settingsRefreshTimer = null
    }
    lastSettingsRefreshAt = Date.now()
    void siteSettings.refresh({ silent: true })
    return
  }
  const now = Date.now()
  const remaining = SETTINGS_REFRESH_THROTTLE_MS - (now - lastSettingsRefreshAt)
  if (remaining <= 0) {
    lastSettingsRefreshAt = now
    void siteSettings.refresh({ silent: true })
    return
  }
  if (settingsRefreshTimer) return
  settingsRefreshTimer = setTimeout(() => {
    settingsRefreshTimer = null
    lastSettingsRefreshAt = Date.now()
    void siteSettings.refresh({ silent: true })
  }, remaining)
}

function handleFocusRefresh() {
  scheduleSettingsRefresh(false)
}

function handleVisibilityRecovery() {
  if (document.visibilityState === 'visible') scheduleSettingsRefresh(false)
}

function stopPendingScrollObserver() {
  pendingScrollObserver?.disconnect()
  pendingScrollObserver = null
  if (pendingScrollTimeout) clearTimeout(pendingScrollTimeout)
  pendingScrollTimeout = null
}

function restoreScrollWhenTargetLayoutMounts(hash: string) {
  stopPendingScrollObserver()
  const apply = () => {
    if (!applyPendingLayoutScroll(document, hash)) return false
    stopPendingScrollObserver()
    return true
  }

  if (apply()) return
  pendingScrollObserver = new MutationObserver(apply)
  pendingScrollObserver.observe(document.documentElement, { childList: true, subtree: true })
  pendingScrollTimeout = setTimeout(stopPendingScrollObserver, 2000)
}

onMounted(() => {
  // Expose a deterministic readiness signal for browser-level regression tests.
  document.documentElement.dataset.euframeHydrated = 'true'
  stopSettingsChanges = onSiteSettingsChanged(() => scheduleSettingsRefresh(true))
  window.addEventListener('focus', handleFocusRefresh)
  document.addEventListener('visibilitychange', handleVisibilityRecovery)

  stopCrossLayoutTransition = setupCrossLayoutViewTransition(router, nuxtApp)

  stopBeforeNavigation = router.beforeEach((to, from) => {
    crossingLayout.value = isCrossLayoutNavigation(to, from)
    if (crossingLayout.value) stopPendingScrollObserver()
  })
  stopAfterNavigation = router.afterEach((to) => {
    if (!crossingLayout.value) return
    const usingNativeViewTransition = typeof (document as Document & { startViewTransition?: unknown }).startViewTransition === 'function'
    if (resolveRouteLayout(to) === false) {
      stopPendingScrollObserver()
      window.scrollTo({ top: 0, behavior: 'auto' })
      return
    }
    restoreScrollWhenTargetLayoutMounts(to.hash)
    if (!usingNativeViewTransition) {
      requestAnimationFrame(() => animateCrossLayoutContentFallback(document))
    }
  })
})

onBeforeUnmount(() => {
  stopSettingsChanges?.()
  window.removeEventListener('focus', handleFocusRefresh)
  document.removeEventListener('visibilitychange', handleVisibilityRecovery)
  if (settingsRefreshTimer) clearTimeout(settingsRefreshTimer)
  stopBeforeNavigation?.()
  stopAfterNavigation?.()
  stopCrossLayoutTransition?.()
  stopPendingScrollObserver()
})

const sameLayoutPageTransition = createSameLayoutPageTransition((element) => {
  // 在 onEnter 调用，此时 element 已插进 AppShell，closest 能拿到本壳、命中更精确。
  // 兜底退回 document：applyPendingLayoutScroll 本来就按 data-layout-scope 过滤，
  // 拿不到 scope 时按 layout 找目标壳同样正确，绝不能因为 scope 为空就整个跳过滚动。
  const scope = element.closest<HTMLElement>('[data-layout-scope]')
  applyPendingLayoutScroll(scope ?? document, route.hash)
})
const pageTransition = computed(() => crossingLayout.value ? false : sameLayoutPageTransition)
</script>

<template>
  <NuxtLoadingIndicator color="var(--md-sys-color-primary)" :height="2" :duration="1600" :throttle="80" />
  <NuxtRouteAnnouncer />
  <NuxtLayout>
    <NuxtPage :transition="pageTransition" />
  </NuxtLayout>
  <!-- 全局 toast 出口：useFeedback / 全局错误钩子最终都喂到这一个 UToaster。
       挂在 app 根防止跨布局重复实例化。 -->
  <UToaster />
  <!-- 全站唯一的登录弹窗：挂在 app 根，跨 layout / 跨路由都不会被卸载，
       入口一律通过 useAuthDialog().openAuthDialog() 打开；仅客户端挂载以避免 SSR Teleport + Transition 水合失配。 -->
  <ClientOnly>
    <AuthDialog v-if="authDialogMounted" />
    <SharePosterHost />
    <CollectionPickerHost />
  </ClientOnly>
  <!-- 全屏沉浸播放层：同样挂 app 根——音频状态在 runtime 单例，
       不受 NuxtLayout 的 out-in 过渡（会整体卸载重建 AppShell）影响。 -->
  <MusicImmersiveOverlay v-if="musicImmersiveMounted" />
  <!-- 富文本与评论插图共用的全局灯箱宿主，复用全站唯一的 ImageLightbox 组件。 -->
  <ImageLightboxHost />
</template>
