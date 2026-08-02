<script setup lang="ts">
import { takePendingScroll } from './utils/page-scroll-buffer'
import { scrollMainToWithCalibration } from './utils/scroll-calibration'
import { computed, onBeforeUnmount, onMounted, onServerPrefetch } from 'vue'
import { gsap } from 'gsap'
import { useHead, useRoute } from '#imports'
import { onSiteSettingsChanged, useSiteSettings } from './composables/system/useSiteSettings'

/**
 * 全局路由替换采用“即时离场 + 轻量进入”的 SPA 动画。
 *
 * NuxtLink 始终执行客户端路由。旧实现同时淡出旧页、模糊并淡入新页，配合 out-in
 * 会制造明显空白帧，看起来像整页刷新。现在旧页不做离场动画，新页仅从 96% 透明度
 * 和 3px 位移恢复，既提供切换反馈，也不会让应用外壳或内容区域消失。
 *
 * 滚动目标由 router.options.ts 的 scrollBehavior 写进 page-scroll-buffer，
 * 这里取出并应用到 [data-testid="app-content"] 主滚动容器。
 *
 * 为什么不能在 nuxt.config.ts 里写 onBeforeEnter：app.pageTransition 只接受可序列化
 * 的配置（string/boolean），函数会被丢弃。<NuxtPage :transition> 接受运行时函数。
 */

const SCROLL_CONTAINER = '[data-testid="app-content"]'
const route = useRoute()
const siteSettings = useSiteSettings()

// 保留 SSR 首屏的站点设置，同时让根组件 setup 始终保持同步。
// app.vue 顶层 await 会把整个客户端 hydration 挂在异步 setup 上；在挂载完成前，
// SSR 输出的 NuxtLink 只是普通 <a>，用户点击侧栏就会触发浏览器整页导航。
onServerPrefetch(() => siteSettings.ensureLoaded())
const favicon = computed(() => siteSettings.site.value.faviconUrl?.trim() || '/favicon.ico')
useHead({
  titleTemplate: computed(() => `%s - ${siteSettings.site.value.siteName || 'EUFrame'}`),
  meta: [
    { name: 'description', content: computed(() => siteSettings.site.value.description || '') },
    { name: 'keywords', content: computed(() => siteSettings.site.value.keywords || '') }
  ],
  link: [{ rel: 'icon', href: favicon }]
})

const SETTINGS_REFRESH_THROTTLE_MS = 1000
let lastSettingsRefreshAt = 0
let settingsRefreshTimer: ReturnType<typeof setTimeout> | null = null
let stopSettingsChanges: (() => void) | null = null

function scheduleSettingsRefresh() {
  const now = Date.now()
  const remaining = SETTINGS_REFRESH_THROTTLE_MS - (now - lastSettingsRefreshAt)
  if (remaining <= 0) {
    lastSettingsRefreshAt = now
    void siteSettings.refresh()
    return
  }
  if (settingsRefreshTimer) return
  settingsRefreshTimer = setTimeout(() => {
    settingsRefreshTimer = null
    lastSettingsRefreshAt = Date.now()
    void siteSettings.refresh()
  }, remaining)
}

function handleVisibilityRecovery() {
  if (document.visibilityState === 'visible') scheduleSettingsRefresh()
}

onMounted(() => {
  // Expose a deterministic readiness signal for browser-level regression tests.
  // Before Vue hydrates, SSR NuxtLink output is intentionally a normal anchor for
  // progressive enhancement; tests must not mistake that pre-hydration behavior for
  // a client-router regression.
  document.documentElement.dataset.euframeHydrated = 'true'
  stopSettingsChanges = onSiteSettingsChanged(scheduleSettingsRefresh)
  window.addEventListener('focus', scheduleSettingsRefresh)
  document.addEventListener('visibilitychange', handleVisibilityRecovery)
})

onBeforeUnmount(() => {
  stopSettingsChanges?.()
  window.removeEventListener('focus', scheduleSettingsRefresh)
  document.removeEventListener('visibilitychange', handleVisibilityRecovery)
  if (settingsRefreshTimer) clearTimeout(settingsRefreshTimer)
})

function getMain(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  return document.querySelector<HTMLElement>(SCROLL_CONTAINER)
}

function applyPendingScroll() {
  const pending = takePendingScroll()
  if (!pending) return
  const main = getMain()
  if (!main) return

  // hash 跳转：scrollBehavior 把 top 留为 null，在这里按 hash 选择器算偏移
  if (pending.top === null && route.hash) {
    const target = document.querySelector<HTMLElement>(route.hash)
    if (target) {
      const top = target.offsetTop - main.offsetTop
      main.scrollTo({ top })
    }
    return
  }

  if (pending.top === null) return

  if (pending.calibrate) {
    scrollMainToWithCalibration(main, pending.top)
  } else {
    main.scrollTop = pending.top
  }
}

function prefersReducedPageMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function clearPageTransitionStyles(element: Element) {
  requestAnimationFrame(() => {
    gsap.set(element, { clearProps: 'opacity,transform,visibility' })
  })
}

function preparePageLeave(element: Element) {
  gsap.killTweensOf(element)
  gsap.set(element, { autoAlpha: 1, y: 0 })
}

function animatePageLeave(element: Element, done: () => void) {
  if (prefersReducedPageMotion()) {
    done()
    return
  }

  gsap.to(element, {
    autoAlpha: 0,
    y: -5,
    duration: 0.34,
    ease: 'power2.inOut',
    onComplete: done
  })
}

function preparePageEnter(element: Element) {
  // Set the initial state before the browser paints the new route. Applying
  // opacity in page:finish would briefly reveal the page and cause a flash.
  gsap.killTweensOf(element)
  gsap.set(element, { autoAlpha: 0, y: 5 })
  applyPendingScroll()
}

function animatePageEnter(element: Element, done: () => void) {
  const reduced = prefersReducedPageMotion()
  gsap.to(element, {
    autoAlpha: 1,
    y: 0,
    duration: reduced ? 0 : 0.34,
    ease: 'power2.inOut',
    onComplete: () => {
      done()
      clearPageTransitionStyles(element)
    }
  })
}

const pageTransition = {
  name: 'page',
  mode: 'out-in' as const,
  css: false,
  onBeforeLeave: preparePageLeave,
  onLeave: animatePageLeave,
  onBeforeEnter: preparePageEnter,
  onEnter: animatePageEnter
}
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
</template>
