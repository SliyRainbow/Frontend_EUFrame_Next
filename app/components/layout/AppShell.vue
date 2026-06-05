<script setup lang="ts">
import { ref } from 'vue'
import AppFooter from './AppFooter.vue'
import AppSidebar from './AppSidebar.vue'
import AppTopbar from './AppTopbar.vue'
import AuthDialog from '../auth/AuthDialog.vue'
import type { NavigationGroup } from '../../types/layout'
import { useSidebarState } from '../../composables/ui/useSidebarState'

/**
 * 全站统一的布局外壳：左侧栏 + 顶栏 + 主体 slot + 页脚。
 *
 * `navigationGroups` / `brandLabelKey` 都是给 layout 注入差异化用的——
 * 默认 layout 不传，admin layout 传入管理员导航 + 自己的品牌名。
 * 这样不同 layout 共用同一份外壳，不必重写折叠 / 抽屉等交互。
 */
defineProps<{
  navigationGroups?: NavigationGroup[]
  brandLabelKey?: string
}>()

const { isCollapsed, toggleSidebar } = useSidebarState()
const isMobileSidebarOpen = ref(false)

function toggleMobileSidebar() {
  isMobileSidebarOpen.value = !isMobileSidebarOpen.value
}

function closeMobileSidebar() {
  isMobileSidebarOpen.value = false
}
</script>

<template>
  <div
    data-testid="app-shell"
    :data-sidebar-collapsed="String(isCollapsed)"
    :class="[
      'relative h-screen overflow-hidden bg-slate-50 text-slate-950 dark:bg-slate-950 dark:text-slate-100',
      'lg:grid lg:transition-[grid-template-columns] lg:duration-200',
      isCollapsed ? 'lg:grid-cols-[5.25rem_minmax(0,1fr)]' : 'lg:grid-cols-[16.5rem_minmax(0,1fr)]'
    ]"
  >
    <div data-testid="desktop-sidebar-region" class="relative z-50 hidden lg:block">
      <AppSidebar
        :collapsed="isCollapsed"
        :groups="navigationGroups"
        :brand-label-key="brandLabelKey"
        @toggle-collapse="toggleSidebar"
      />
    </div>
    <div
      v-if="isMobileSidebarOpen"
      data-testid="mobile-sidebar-backdrop"
      class="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
      @click="closeMobileSidebar"
    />
    <div
      data-testid="mobile-sidebar-drawer"
      :data-open="String(isMobileSidebarOpen)"
      :class="[
        'fixed inset-y-0 left-0 z-50 w-64 transition-transform duration-200 lg:hidden',
        isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
      ]"
    >
      <AppSidebar
        :collapsed="false"
        :groups="navigationGroups"
        :brand-label-key="brandLabelKey"
        @toggle-collapse="closeMobileSidebar"
      />
    </div>
    <div data-testid="app-frame" class="grid h-screen min-w-0 grid-rows-[4rem_minmax(0,1fr)_2.75rem]">
      <AppTopbar @toggle-mobile-sidebar="toggleMobileSidebar" />
      <main data-testid="app-content" class="min-w-0 overflow-auto p-4 sm:p-5">
        <slot />
      </main>
      <AppFooter />
    </div>
    <AuthDialog />
  </div>
</template>
