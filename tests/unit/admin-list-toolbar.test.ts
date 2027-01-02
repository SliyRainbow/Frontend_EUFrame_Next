import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import AdminListToolbar, { type AdminToolbarTab } from '../../app/components/admin/AdminListToolbar.vue'

interface TabMetrics {
  left: number
  top: number
  width: number
  height: number
}

interface MockResizeObserverRecord {
  callback: ResizeObserverCallback
  observed: Element[]
  disconnect: ReturnType<typeof vi.fn<() => void>>
}

function createResizeObserverHarness() {
  const instances: MockResizeObserverRecord[] = []

  class MockResizeObserver {
    readonly record: MockResizeObserverRecord

    constructor(callback: ResizeObserverCallback) {
      this.record = {
        callback,
        observed: [],
        disconnect: vi.fn()
      }
      instances.push(this.record)
    }

    observe(target: Element) {
      this.record.observed.push(target)
    }

    unobserve() {}

    disconnect() {
      this.record.disconnect()
    }
  }

  return {
    MockResizeObserver,
    instances,
    triggerLatest() {
      const latest = instances.at(-1)
      if (!latest) throw new Error('No ResizeObserver instance created')
      latest.callback([], latest as unknown as ResizeObserver)
    }
  }
}

function createRafHarness() {
  let nextId = 1
  const pending = new Map<number, FrameRequestCallback>()
  const requestAnimationFrameMock = vi.fn((cb: FrameRequestCallback) => {
    const id = nextId++
    pending.set(id, cb)
    return id
  })
  const cancelAnimationFrameMock = vi.fn((id: number) => {
    pending.delete(id)
  })

  return {
    requestAnimationFrameMock,
    cancelAnimationFrameMock,
    pending,
    flushFrames() {
      const callbacks = Array.from(pending.entries())
      pending.clear()
      for (const [, cb] of callbacks) {
        cb(16)
      }
    }
  }
}

function defineElementMetrics(el: HTMLElement, metrics: TabMetrics, onWidthRead?: () => void) {
  Object.defineProperties(el, {
    offsetLeft: {
      configurable: true,
      get: () => metrics.left
    },
    offsetTop: {
      configurable: true,
      get: () => metrics.top
    },
    offsetWidth: {
      configurable: true,
      get: () => {
        onWidthRead?.()
        return metrics.width
      }
    },
    offsetHeight: {
      configurable: true,
      get: () => metrics.height
    }
  })
}

describe('AdminListToolbar ResizeObserver and geometry sync', () => {
  const initialTabs = (): AdminToolbarTab[] => [
    { key: 'queue', label: '待审队列', badge: 3 },
    { key: 'all', label: '全部作品' },
    { key: 'published', label: '已发布' }
  ]

  it('does not recreate ResizeObserver or run duplicate geometry syncs on badge updates, and coalesces resize notifications per frame', async () => {
    const ro = createResizeObserverHarness()
    const raf = createRafHarness()
    vi.stubGlobal('ResizeObserver', ro.MockResizeObserver)
    vi.stubGlobal('requestAnimationFrame', raf.requestAnimationFrameMock)
    vi.stubGlobal('cancelAnimationFrame', raf.cancelAnimationFrameMock)

    const wrapper = mount(AdminListToolbar, {
      props: {
        tabs: initialTabs(),
        activeKey: 'queue',
        testId: 'admin-toolbar'
      }
    })

    const queueMetrics: TabMetrics = { left: 4, top: 2, width: 96, height: 36 }
    const widthReads = vi.fn()
    const queueTab = wrapper.get('[data-testid="admin-toolbar-tab-queue"]').element as HTMLElement
    defineElementMetrics(queueTab, queueMetrics, widthReads)

    await nextTick()
    await nextTick()

    expect(ro.instances).toHaveLength(1)
    expect(ro.instances[0]!.observed).toHaveLength(4) // tabsHost + 3 tabs
    expect(ro.instances[0]!.disconnect).not.toHaveBeenCalled()
    expect(widthReads).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[role="tablist"]').attributes('data-glider-ready')).toBe('true')
    expect(wrapper.get('.admin-list-toolbar__glider').attributes('style')).toContain('width: 96px')

    widthReads.mockClear()

    // Update badge count and label without changing tab keys or order
    await wrapper.setProps({
      tabs: [
        { key: 'queue', label: '待审队列', badge: 12 },
        { key: 'all', label: '全部作品' },
        { key: 'published', label: '已发布' }
      ]
    })
    await nextTick()

    expect(wrapper.get('[data-testid="admin-toolbar-tab-queue"]').text()).toContain('12')
    expect(ro.instances).toHaveLength(1)
    expect(ro.instances[0]!.disconnect).not.toHaveBeenCalled()
    expect(widthReads).not.toHaveBeenCalled()

    // Simulate the badge growth causing multiple ResizeObserver callbacks in the same frame
    queueMetrics.width = 112
    ro.triggerLatest()
    ro.triggerLatest()
    ro.triggerLatest()

    expect(raf.requestAnimationFrameMock).toHaveBeenCalledTimes(1)
    expect(widthReads).not.toHaveBeenCalled()

    raf.flushFrames()
    await nextTick()

    expect(widthReads).toHaveBeenCalledTimes(1)
    expect(wrapper.get('.admin-list-toolbar__glider').attributes('style')).toContain('width: 112px')
  })

  it('re-observes tabs when tab keys are added, removed, or reordered', async () => {
    const ro = createResizeObserverHarness()
    const raf = createRafHarness()
    vi.stubGlobal('ResizeObserver', ro.MockResizeObserver)
    vi.stubGlobal('requestAnimationFrame', raf.requestAnimationFrameMock)
    vi.stubGlobal('cancelAnimationFrame', raf.cancelAnimationFrameMock)

    const wrapper = mount(AdminListToolbar, {
      props: {
        tabs: initialTabs(),
        activeKey: 'queue',
        testId: 'admin-toolbar'
      }
    })
    await nextTick()

    expect(ro.instances).toHaveLength(1)
    expect(ro.instances[0]!.observed).toHaveLength(4)

    // Add a tab key
    await wrapper.setProps({
      tabs: [
        ...initialTabs(),
        { key: 'rejected', label: '已驳回' }
      ]
    })
    await nextTick()

    expect(ro.instances[0]!.disconnect).toHaveBeenCalledTimes(1)
    expect(ro.instances).toHaveLength(2)
    expect(ro.instances[1]!.observed).toHaveLength(5) // tabsHost + 4 tabs

    // Remove a tab key
    await wrapper.setProps({
      tabs: [
        { key: 'queue', label: '待审队列', badge: 3 },
        { key: 'all', label: '全部作品' }
      ]
    })
    await nextTick()

    expect(ro.instances[1]!.disconnect).toHaveBeenCalledTimes(1)
    expect(ro.instances).toHaveLength(3)
    expect(ro.instances[2]!.observed).toHaveLength(3) // tabsHost + 2 tabs

    // Reorder existing tab keys
    await wrapper.setProps({
      tabs: [
        { key: 'all', label: '全部作品' },
        { key: 'queue', label: '待审队列', badge: 3 }
      ]
    })
    await nextTick()

    expect(ro.instances[2]!.disconnect).toHaveBeenCalledTimes(1)
    expect(ro.instances).toHaveLength(4)
    expect(ro.instances[3]!.observed).toHaveLength(3)
  })

  it('cancels any pending resize animation frame and disconnects ResizeObserver on unmount', async () => {
    const ro = createResizeObserverHarness()
    const raf = createRafHarness()
    vi.stubGlobal('ResizeObserver', ro.MockResizeObserver)
    vi.stubGlobal('requestAnimationFrame', raf.requestAnimationFrameMock)
    vi.stubGlobal('cancelAnimationFrame', raf.cancelAnimationFrameMock)

    const wrapper = mount(AdminListToolbar, {
      props: {
        tabs: initialTabs(),
        activeKey: 'queue',
        testId: 'admin-toolbar'
      }
    })
    await nextTick()

    ro.triggerLatest()
    expect(raf.requestAnimationFrameMock).toHaveBeenCalledTimes(1)
    expect(raf.pending.size).toBe(1)

    const [pendingFrameId] = Array.from(raf.pending.keys())
    wrapper.unmount()

    expect(raf.cancelAnimationFrameMock).toHaveBeenCalledWith(pendingFrameId)
    expect(raf.pending.size).toBe(0)
    expect(ro.instances[0]!.disconnect).toHaveBeenCalledTimes(1)
  })

  it('preserves animated glider positioning and horizontal overflow scrolling on activeKey change', async () => {
    const ro = createResizeObserverHarness()
    const raf = createRafHarness()
    vi.stubGlobal('ResizeObserver', ro.MockResizeObserver)
    vi.stubGlobal('requestAnimationFrame', raf.requestAnimationFrameMock)
    vi.stubGlobal('cancelAnimationFrame', raf.cancelAnimationFrameMock)

    const wrapper = mount(AdminListToolbar, {
      props: {
        tabs: initialTabs(),
        activeKey: 'queue',
        testId: 'admin-toolbar'
      }
    })

    const host = wrapper.get('[role="tablist"]').element as HTMLElement
    Object.defineProperties(host, {
      scrollWidth: { configurable: true, get: () => 480 },
      clientWidth: { configurable: true, get: () => 200 }
    })

    const queueTab = wrapper.get('[data-testid="admin-toolbar-tab-queue"]').element as HTMLElement
    const publishedTab = wrapper.get('[data-testid="admin-toolbar-tab-published"]').element as HTMLElement
    defineElementMetrics(queueTab, { left: 0, top: 0, width: 90, height: 36 })
    defineElementMetrics(publishedTab, { left: 260, top: 0, width: 80, height: 36 })

    await nextTick()
    await nextTick()
    expect(wrapper.get('.admin-list-toolbar__glider').classes()).not.toContain('admin-list-toolbar__glider--animated')

    // Queue a pending resize frame, then switch activeKey before it flushes
    ro.triggerLatest()
    expect(raf.pending.size).toBe(1)

    await wrapper.setProps({ activeKey: 'published' })
    await nextTick()
    await nextTick()

    expect(raf.pending.size).toBe(0)
    expect(wrapper.get('.admin-list-toolbar__glider').classes()).toContain('admin-list-toolbar__glider--animated')
    expect(wrapper.get('.admin-list-toolbar__glider').attributes('style')).toContain('width: 80px')
    expect(wrapper.get('.admin-list-toolbar__glider').attributes('style')).toContain('translate3d(260px, 0px, 0)')
    expect(host.scrollLeft).toBe(200) // 260 - (200 - 80) / 2
  })
})
