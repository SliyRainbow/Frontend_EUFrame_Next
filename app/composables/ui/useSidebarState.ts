import { ref } from 'vue'

export const SIDEBAR_TRANSITION_START_EVENT = 'euframe:sidebar-transition-start'
export const SIDEBAR_TRANSITION_END_EVENT = 'euframe:sidebar-transition-end'

export function isSidebarTransitioning(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.sidebarTransitioning === 'true'
}

export function useSidebarState(_key = 'app-sidebar-collapsed') {
  const isCollapsed = ref(false)

  function toggleSidebar() {
    isCollapsed.value = !isCollapsed.value
  }

  function setSidebarCollapsed(value: boolean) {
    isCollapsed.value = value
  }

  return {
    isCollapsed,
    toggleSidebar,
    setSidebarCollapsed
  }
}
