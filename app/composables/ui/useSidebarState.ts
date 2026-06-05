import { ref } from 'vue'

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
