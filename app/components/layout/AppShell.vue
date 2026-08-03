<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { gsap } from 'gsap'
import AppFooter from './AppFooter.vue'
import AppSidebar from './AppSidebar.vue'
import AppTopbar from './AppTopbar.vue'
import GlobalAnnouncement from './GlobalAnnouncement.vue'
import type { NavigationGroup } from '../../types/layout'
import { navigationGroups as defaultGroups } from '../../config/navigation'
import { useSidebarState } from '../../composables/ui/useSidebarState'
import { useSiteSettings } from '../../composables/system/useSiteSettings'

/**
 * 全站统一的布局外壳：左侧栏 + 顶栏 + 主体 slot + 页脚。
 *
 * `navigationGroups` / `brandLabelKey` 都是给 layout 注入差异化用的——
 * 默认 layout 不传，admin layout 传入管理员导航 + 自己的品牌名。
 * 这样不同 layout 共用同一份外壳，不必重写折叠 / 抽屉等交互。
 */
const props = defineProps<{
  navigationGroups?: NavigationGroup[]
  brandLabelKey?: string
  /** 管理端外壳：顶栏切到「设置项搜索」并隐藏签到 / 上传等前台动作。 */
  admin?: boolean
}>()

const { isCollapsed } = useSidebarState()
const isMobileSidebarOpen = ref(false)
const shellRef = ref<HTMLElement | null>(null)

const SIDEBAR_EXPANDED_WIDTH = '16.5rem'
const SIDEBAR_COLLAPSED_WIDTH = '5.25rem'

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

function animateSidebarGrid(collapsed: boolean) {
  const shell = shellRef.value
  if (!shell) return

  gsap.killTweensOf(shell)

  if (prefersReducedMotion()) {
    gsap.set(shell, { '--sidebar-width': collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_EXPANDED_WIDTH })
    return
  }

  gsap.to(shell, {
    '--sidebar-width': collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_EXPANDED_WIDTH,
    duration: 0.34,
    ease: 'power3.out',
    overwrite: 'auto',
    onComplete: () => undefined
  })
}

function toggleDesktopSidebar() {
  const nextCollapsed = !isCollapsed.value
  isCollapsed.value = nextCollapsed
  // Vue applies the new grid class on the next tick. Starting GSAP now lets it
  // capture the current track width before the class target takes effect.
  animateSidebarGrid(nextCollapsed)
}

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
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        const moduleKey = navItemModuleMap[item.key]
        return !moduleKey || siteSettings.isModuleEnabled(moduleKey)
      })
    }))
    .filter((group) => group.items.length > 0)
})

onMounted(() => {
  void siteSettings.ensureLoaded()
})

onBeforeUnmount(() => {
  if (shellRef.value) gsap.killTweensOf(shellRef.value)
})

function toggleMobileSidebar() {
  isMobileSidebarOpen.value = !isMobileSidebarOpen.value
}

function closeMobileSidebar() {
  isMobileSidebarOpen.value = false
}
</script>

<template>
  <div
    ref="shellRef"
    data-testid="app-shell"
    style="--sidebar-width: 16.5rem"
    :data-sidebar-collapsed="String(isCollapsed)"
    :class="[
      'relative h-screen overflow-hidden bg-slate-50 text-slate-950 dark:bg-slate-950 dark:text-slate-100',
      'lg:grid',
      'lg:grid-cols-[var(--sidebar-width)_minmax(0,1fr)]'
    ]"
  >
    <div data-testid="desktop-sidebar-region" class="relative z-50 hidden h-full min-h-0 lg:block">
      <AppSidebar
        :collapsed="isCollapsed"
        :groups="visibleNavigationGroups"
        :brand-label-key="brandLabelKey"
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
      data-testid="mobile-sidebar-drawer"
      :data-open="String(isMobileSidebarOpen)"
      :class="[
        'fixed inset-y-0 left-0 z-50 h-full min-h-0 w-64 transition-transform duration-200 lg:hidden',
        isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
      ]"
    >
      <AppSidebar
        :collapsed="false"
        :groups="visibleNavigationGroups"
        :brand-label-key="brandLabelKey"
        @toggle-collapse="closeMobileSidebar"
        @navigate="closeMobileSidebar"
      />
    </div>
    <div data-testid="app-frame" class="flex h-screen min-w-0 flex-col">
      <GlobalAnnouncement />
      <AppTopbar :admin="props.admin" @toggle-mobile-sidebar="toggleMobileSidebar" />
      <main data-testid="app-content" class="min-h-0 min-w-0 flex-1 overflow-auto p-4 sm:p-5">
        <slot />
      </main>
      <AppFooter />
    </div>
  </div>
</template>
