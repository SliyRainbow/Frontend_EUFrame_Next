import { afterEach, describe, expect, it } from 'vitest'
import {
  SIDEBAR_TRANSITION_END_EVENT,
  SIDEBAR_TRANSITION_START_EVENT,
  isSidebarTransitioning,
  useSidebarState
} from '../../app/composables/ui/useSidebarState'

describe('useSidebarState', () => {
  afterEach(() => {
    delete document.documentElement.dataset.sidebarTransitioning
  })

  it('exports the expected sidebar transition event names', () => {
    expect(SIDEBAR_TRANSITION_START_EVENT).toBe('euframe:sidebar-transition-start')
    expect(SIDEBAR_TRANSITION_END_EVENT).toBe('euframe:sidebar-transition-end')
  })

  it('reports whether the document is currently in a sidebar transition', () => {
    expect(isSidebarTransitioning()).toBe(false)

    document.documentElement.dataset.sidebarTransitioning = 'true'
    expect(isSidebarTransitioning()).toBe(true)

    document.documentElement.dataset.sidebarTransitioning = 'false'
    expect(isSidebarTransitioning()).toBe(false)

    delete document.documentElement.dataset.sidebarTransitioning
    expect(isSidebarTransitioning()).toBe(false)
  })

  it('toggles and updates sidebar collapsed state', () => {
    const { isCollapsed, toggleSidebar, setSidebarCollapsed } = useSidebarState()

    expect(isCollapsed.value).toBe(false)
    toggleSidebar()
    expect(isCollapsed.value).toBe(true)
    setSidebarCollapsed(false)
    expect(isCollapsed.value).toBe(false)
  })
})
