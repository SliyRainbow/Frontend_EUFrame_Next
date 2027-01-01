import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useMascotCompanion } from '../../app/composables/mascot/useMascotCompanion'
import { resetNuxtAppMock, setMockRoute, useRouter } from '../mocks/nuxt-imports'

const MASCOT_PREFS_KEY = 'euframe-mascot-prefs-v3'

interface ScrollMetrics {
  scrollHeight: number
  clientHeight: number
  scrollTop: number
  reads: {
    scrollHeight: number
    clientHeight: number
    scrollTop: number
  }
}

function createAppContent(linkPaths: string[] = [], metrics?: Partial<Pick<ScrollMetrics, 'scrollHeight' | 'clientHeight' | 'scrollTop'>>) {
  const main = document.createElement('main')
  main.dataset.testid = 'app-content'

  const state: ScrollMetrics = {
    scrollHeight: metrics?.scrollHeight ?? 2000,
    clientHeight: metrics?.clientHeight ?? 800,
    scrollTop: metrics?.scrollTop ?? 0,
    reads: {
      scrollHeight: 0,
      clientHeight: 0,
      scrollTop: 0
    }
  }

  Object.defineProperty(main, 'scrollHeight', {
    configurable: true,
    get() {
      state.reads.scrollHeight += 1
      return state.scrollHeight
    }
  })
  Object.defineProperty(main, 'clientHeight', {
    configurable: true,
    get() {
      state.reads.clientHeight += 1
      return state.clientHeight
    }
  })
  Object.defineProperty(main, 'scrollTop', {
    configurable: true,
    get() {
      state.reads.scrollTop += 1
      return state.scrollTop
    },
    set(value: number) {
      state.scrollTop = value
    }
  })

  for (const path of linkPaths) {
    const anchor = document.createElement('a')
    anchor.setAttribute('href', path)
    anchor.textContent = path
    main.appendChild(anchor)
  }

  document.body.appendChild(main)
  return { main, state }
}

function mountCompanion() {
  let api!: ReturnType<typeof useMascotCompanion>
  const Harness = defineComponent({
    setup() {
      api = useMascotCompanion()
      return () => null
    }
  })
  const wrapper = mount(Harness)
  return { wrapper, api }
}

async function flushObserverAndFrames() {
  await Promise.resolve()
  await Promise.resolve()
  await nextTick()
}

describe('useMascotCompanion DOM observer scoping and lazy resource scans', () => {
  beforeEach(() => {
    resetNuxtAppMock()
    document.body.innerHTML = ''
    localStorage.clear()
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0)
      return 1
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
  })

  afterEach(() => {
    document.body.innerHTML = ''
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('performs zero layout reads and zero anchor scans while collapsed on mount and during class-toggle bursts', async () => {
    setMockRoute({ path: '/' })
    const { main, state } = createAppContent(['/video/1', '/music/2', '/gallery/3'])
    const queryAllSpy = vi.spyOn(main, 'querySelectorAll')
    const addListenerSpy = vi.spyOn(main, 'addEventListener')

    const { api } = mountCompanion()
    expect(api.collapsed.value).toBe(true)
    expect(state.reads).toEqual({ scrollHeight: 0, clientHeight: 0, scrollTop: 0 })
    expect(queryAllSpy).not.toHaveBeenCalled()
    expect(addListenerSpy).not.toHaveBeenCalledWith('scroll', expect.any(Function), expect.anything())

    const chip = document.createElement('div')
    main.appendChild(chip)
    for (let i = 0; i < 20; i += 1) {
      chip.classList.toggle('is-active')
    }
    await flushObserverAndFrames()

    expect(state.reads).toEqual({ scrollHeight: 0, clientHeight: 0, scrollTop: 0 })
    expect(queryAllSpy).not.toHaveBeenCalled()
  })

  it('restores collapsed: false from localStorage on mount, binds passive scroll listener, and syncs scroll and resources once', async () => {
    setMockRoute({ path: '/' })
    localStorage.setItem(MASCOT_PREFS_KEY, JSON.stringify({ collapsed: false }))
    const { main, state } = createAppContent(['/video/101'], {
      scrollHeight: 2000,
      clientHeight: 800,
      scrollTop: 600
    })
    const addListenerSpy = vi.spyOn(main, 'addEventListener')

    const { api } = mountCompanion()
    expect(api.collapsed.value).toBe(false)
    expect(addListenerSpy).toHaveBeenCalledWith('scroll', expect.any(Function), { passive: true })
    expect(state.reads.scrollHeight).toBe(1)
    expect(api.signState.value.action).toBe('top')
    expect(api.signState.value.title).toBe('已览 50%')

    state.scrollTop = 0
    main.dispatchEvent(new Event('scroll'))
    expect(api.signState.value.action).toBe('random')
  })

  it('binds passive scroll listener on expand and detaches scroll and content observers on collapse', async () => {
    setMockRoute({ path: '/' })
    const { main, state } = createAppContent([], {
      scrollHeight: 2000,
      clientHeight: 800,
      scrollTop: 0
    })
    const addListenerSpy = vi.spyOn(main, 'addEventListener')
    const removeListenerSpy = vi.spyOn(main, 'removeEventListener')
    const queryAllSpy = vi.spyOn(main, 'querySelectorAll')

    const { api } = mountCompanion()
    expect(addListenerSpy).not.toHaveBeenCalled()

    api.setCollapsed(false)
    expect(addListenerSpy).toHaveBeenCalledWith('scroll', expect.any(Function), { passive: true })
    expect(api.signState.value.action).toBe('ask')

    const dynamicAnchor = document.createElement('a')
    dynamicAnchor.setAttribute('href', '/literature/88')
    main.appendChild(dynamicAnchor)
    await flushObserverAndFrames()
    expect(api.signState.value.action).toBe('random')

    state.scrollTop = 720
    main.dispatchEvent(new Event('scroll'))
    expect(api.signState.value.action).toBe('top')
    expect(api.signState.value.title).toBe('已览 60%')

    api.setCollapsed(true)
    expect(removeListenerSpy).toHaveBeenCalledWith('scroll', expect.any(Function))

    const readsBefore = { ...state.reads }
    const scansBefore = queryAllSpy.mock.calls.length
    state.scrollTop = 100
    main.dispatchEvent(new Event('scroll'))
    const anotherAnchor = document.createElement('a')
    anotherAnchor.setAttribute('href', '/games/99')
    main.appendChild(anotherAnchor)
    await flushObserverAndFrames()

    expect(state.reads).toEqual(readsBefore)
    expect(queryAllSpy.mock.calls.length).toBe(scansBefore)
  })

  it('hides mascot for modals and backdrops while ignoring unrelated attribute and DOM mutations', async () => {
    setMockRoute({ path: '/' })
    createAppContent()
    const rafSpy = vi.mocked(window.requestAnimationFrame)

    const { api } = mountCompanion()
    expect(api.workspaceHidden.value).toBe(false)
    rafSpy.mockClear()

    // Unrelated <details open> and plain element insertion should not schedule modal checks
    const details = document.createElement('details')
    document.body.appendChild(details)
    details.setAttribute('open', '')
    const plain = document.createElement('div')
    plain.className = 'card'
    document.body.appendChild(plain)
    plain.classList.add('hover')
    await flushObserverAndFrames()
    expect(rafSpy).not.toHaveBeenCalled()
    expect(api.workspaceHidden.value).toBe(false)

    // <dialog open>
    const dialog = document.createElement('dialog')
    document.body.appendChild(dialog)
    dialog.setAttribute('open', '')
    await flushObserverAndFrames()
    expect(api.workspaceHidden.value).toBe(true)

    dialog.removeAttribute('open')
    await flushObserverAndFrames()
    expect(api.workspaceHidden.value).toBe(false)

    // <md-dialog open>
    const mdDialog = document.createElement('md-dialog')
    document.body.appendChild(mdDialog)
    mdDialog.setAttribute('open', '')
    await flushObserverAndFrames()
    expect(api.workspaceHidden.value).toBe(true)

    mdDialog.removeAttribute('open')
    await flushObserverAndFrames()
    expect(api.workspaceHidden.value).toBe(false)

    // [role="dialog"][aria-modal="true"]
    const ariaDialog = document.createElement('div')
    ariaDialog.setAttribute('role', 'dialog')
    document.body.appendChild(ariaDialog)
    ariaDialog.setAttribute('aria-modal', 'true')
    await flushObserverAndFrames()
    expect(api.workspaceHidden.value).toBe(true)

    ariaDialog.setAttribute('aria-modal', 'false')
    await flushObserverAndFrames()
    expect(api.workspaceHidden.value).toBe(false)

    // [data-testid="mobile-sidebar-backdrop"]
    const backdrop = document.createElement('div')
    backdrop.dataset.testid = 'mobile-sidebar-backdrop'
    document.body.appendChild(backdrop)
    await flushObserverAndFrames()
    expect(api.workspaceHidden.value).toBe(true)

    backdrop.remove()
    await flushObserverAndFrames()
    expect(api.workspaceHidden.value).toBe(false)
  })

  it('tracks .art-video-player .art-fullscreen-web both in place and when moved into document.body', async () => {
    setMockRoute({ path: '/video/42' })
    const { main } = createAppContent()
    const rafSpy = vi.mocked(window.requestAnimationFrame)

    const player = document.createElement('div')
    player.className = 'art-video-player'
    const childControl = document.createElement('div')
    childControl.className = 'art-control'
    player.appendChild(childControl)
    main.appendChild(player)

    const { api } = mountCompanion()
    expect(api.workspaceHidden.value).toBe(false)
    rafSpy.mockClear()

    // Class toggles on descendants of .art-video-player should NOT trigger modal checks
    childControl.classList.add('art-hover')
    childControl.classList.remove('art-hover')
    await flushObserverAndFrames()
    expect(rafSpy).not.toHaveBeenCalled()

    // In-place .art-fullscreen-web toggle on .art-video-player hides mascot
    player.classList.add('art-fullscreen-web')
    await flushObserverAndFrames()
    expect(api.workspaceHidden.value).toBe(true)

    player.classList.remove('art-fullscreen-web')
    await flushObserverAndFrames()
    expect(api.workspaceHidden.value).toBe(false)

    // ArtPlayer moving .art-video-player into document.body while toggling web fullscreen
    player.classList.add('art-fullscreen-web')
    document.body.appendChild(player)
    await flushObserverAndFrames()
    expect(api.workspaceHidden.value).toBe(true)

    player.classList.remove('art-fullscreen-web')
    main.appendChild(player)
    await flushObserverAndFrames()
    expect(api.workspaceHidden.value).toBe(false)
  })

  it('short-circuits hasVisibleResources on the first matching anchor and collects up to 40 links on demand in pickRandomResource', async () => {
    setMockRoute({ path: '/' })
    const links = Array.from({ length: 50 }, (_, index) => `/video/${index + 1}`)
    const { main } = createAppContent(links)

    // Add a comment panel anchor before valid links to verify it is skipped
    const commentPanel = document.createElement('div')
    commentPanel.dataset.testid = 'comment-panel'
    const commentAnchor = document.createElement('a')
    commentAnchor.setAttribute('href', '/video/999')
    commentPanel.appendChild(commentAnchor)
    main.prepend(commentPanel)

    const getAttrSpy = vi.spyOn(HTMLAnchorElement.prototype, 'getAttribute')
    const { api } = mountCompanion()

    api.setCollapsed(false)
    expect(api.signState.value.action).toBe('random')
    // Only inspected commentAnchor + first valid link (/video/1), NOT all 50 links
    expect(getAttrSpy.mock.calls.filter(([name]) => name === 'href').length).toBe(2)

    // pickRandomResource collects up to 40 unique links on demand
    getAttrSpy.mockClear()
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.999)
    const router = useRouter()
    await api.handleSignClick()

    expect(router.push).toHaveBeenCalledWith('/video/40')
    expect(getAttrSpy.mock.calls.filter(([name]) => name === 'href').length).toBe(41)
    randomSpy.mockRestore()
  })

  it('skips resource scans and content observer on non-resource routes and disconnects scoped observers on route change and unmount', async () => {
    setMockRoute({ path: '/' })
    const { main } = createAppContent(['/video/1'])
    const player = document.createElement('div')
    player.className = 'art-video-player'
    main.appendChild(player)

    const disconnectSpy = vi.spyOn(MutationObserver.prototype, 'disconnect')
    const queryAllSpy = vi.spyOn(main, 'querySelectorAll')

    const { wrapper, api } = mountCompanion()
    api.setCollapsed(false)
    expect(api.signState.value.action).toBe('random')

    // Navigate to a non-resource route (/community)
    queryAllSpy.mockClear()
    disconnectSpy.mockClear()
    player.remove()
    setMockRoute({ path: '/community' })
    await flushObserverAndFrames()

    expect(disconnectSpy).toHaveBeenCalled()
    expect(queryAllSpy).not.toHaveBeenCalled()
    expect(api.signState.value.action).toBe('ask')

    // Mutating app-content on /community should not scan anchors
    const link = document.createElement('a')
    link.setAttribute('href', '/music/55')
    main.appendChild(link)
    await flushObserverAndFrames()
    expect(queryAllSpy).not.toHaveBeenCalled()

    // Unmount disconnects all remaining observers
    disconnectSpy.mockClear()
    wrapper.unmount()
    expect(disconnectSpy).toHaveBeenCalled()
  })

  it('attaches .art-video-player observer when mounted asynchronously and supports archive/search resource signs and fallback navigation', async () => {
    setMockRoute({ path: '/search' })
    const { main } = createAppContent()
    const { api } = mountCompanion()

    // Async ArtPlayer mount after composable is already mounted
    const wrapperDiv = document.createElement('div')
    const player = document.createElement('div')
    player.className = 'art-video-player'
    wrapperDiv.appendChild(player)
    main.appendChild(wrapperDiv)
    await flushObserverAndFrames()

    player.classList.add('art-fullscreen-web')
    await flushObserverAndFrames()
    expect(api.workspaceHidden.value).toBe(true)

    player.classList.remove('art-fullscreen-web')
    await flushObserverAndFrames()
    expect(api.workspaceHidden.value).toBe(false)

    // Search and archive routes support resource sign when expanded
    api.setCollapsed(false)
    expect(api.signState.value.action).toBe('ask')

    const router = useRouter()
    await api.handleQuickChip('random')
    expect(router.push).toHaveBeenCalledTimes(1)

    const resultLink = document.createElement('a')
    resultLink.setAttribute('href', '/gallery/12')
    main.appendChild(resultLink)
    await flushObserverAndFrames()
    expect(api.signState.value.action).toBe('random')

    setMockRoute({ path: '/video' })
    await flushObserverAndFrames()
    expect(api.signState.value.action).toBe('random')
  })

  it('benchmark: eliminates observer callbacks and anchor scans across 100 synthetic class toggles while collapsed', async () => {
    setMockRoute({ path: '/' })
    const links = Array.from({ length: 30 }, (_, index) => `/music/${index + 1}`)
    const { main, state } = createAppContent(links)
    const toggleTarget = document.createElement('div')
    main.appendChild(toggleTarget)

    // 1. Baseline: legacy global document.body observer with attributeFilter: ['open', 'aria-modal', 'class']
    let baselineCallbacks = 0
    let baselineAnchorScans = 0
    const baselineObserver = new MutationObserver(() => {
      baselineCallbacks += 1
      baselineAnchorScans += main.querySelectorAll('a[href]').length
    })
    baselineObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['open', 'aria-modal', 'class']
    })

    for (let i = 0; i < 100; i += 1) {
      toggleTarget.classList.toggle(`burst-${i % 2}`)
      await Promise.resolve()
    }
    baselineObserver.disconnect()

    expect(baselineCallbacks).toBeGreaterThanOrEqual(100)
    expect(baselineAnchorScans).toBeGreaterThanOrEqual(3000)

    // 2. Scoped implementation: useMascotCompanion while collapsed
    const queryAllSpy = vi.spyOn(main, 'querySelectorAll')
    const rafSpy = vi.mocked(window.requestAnimationFrame)
    rafSpy.mockClear()
    state.reads.scrollHeight = 0
    state.reads.clientHeight = 0
    state.reads.scrollTop = 0

    const { api } = mountCompanion()
    expect(api.collapsed.value).toBe(true)

    for (let i = 0; i < 100; i += 1) {
      toggleTarget.classList.toggle(`after-${i % 2}`)
      await Promise.resolve()
    }
    await flushObserverAndFrames()

    expect(rafSpy).not.toHaveBeenCalled()
    expect(queryAllSpy).not.toHaveBeenCalled()
    expect(state.reads).toEqual({ scrollHeight: 0, clientHeight: 0, scrollTop: 0 })
  })

  it('coalesces multiple scroll events within one animation frame into a single layout read and quantizes scrollProgress', async () => {
    setMockRoute({ path: '/literature/12' })
    localStorage.setItem(MASCOT_PREFS_KEY, JSON.stringify({ collapsed: false }))
    const { main, state } = createAppContent([], {
      scrollHeight: 2200,
      clientHeight: 200,
      scrollTop: 0
    })

    let nextFrameId = 10
    const queuedFrames = new Map<number, FrameRequestCallback>()
    vi.mocked(window.requestAnimationFrame).mockImplementation((cb) => {
      const id = nextFrameId++
      queuedFrames.set(id, cb)
      return id
    })
    vi.mocked(window.cancelAnimationFrame).mockImplementation((id) => {
      queuedFrames.delete(id)
    })

    const { api, wrapper } = mountCompanion()
    expect(state.reads).toEqual({ scrollHeight: 1, clientHeight: 1, scrollTop: 1 })
    expect(api.signState.value.progress).toBeNull()

    // Burst 10 scroll events in a single animation frame (progress stays below 0.05 detail threshold)
    for (let px = 1; px <= 10; px += 1) {
      state.scrollTop = px * 5
      main.dispatchEvent(new Event('scroll'))
    }
    expect(queuedFrames.size).toBe(1)
    expect(state.reads).toEqual({ scrollHeight: 1, clientHeight: 1, scrollTop: 1 })

    // Flushing the single RAF performs exactly one set of layout reads (50 / 2000 = 0.025 -> 0.03 <= 0.05)
    for (const [id, cb] of [...queuedFrames.entries()]) {
      queuedFrames.delete(id)
      cb(16)
    }
    expect(state.reads).toEqual({ scrollHeight: 2, clientHeight: 2, scrollTop: 2 })
    expect(api.signState.value.progress).toBeNull()

    // Crossing the 0.05 detail threshold quantizes progress to 1% steps (123 / 2000 = 0.0615 -> 0.06)
    state.scrollTop = 123
    main.dispatchEvent(new Event('scroll'))
    state.scrollTop = 124
    main.dispatchEvent(new Event('scroll'))
    expect(queuedFrames.size).toBe(1)
    for (const [id, cb] of [...queuedFrames.entries()]) {
      queuedFrames.delete(id)
      cb(32)
    }
    expect(state.reads).toEqual({ scrollHeight: 3, clientHeight: 3, scrollTop: 3 })
    expect(api.signState.value.progress).toBe(0.06)

    // Sub-1% delta that quantizes to the same 0.06 value does not mutate signState
    const signRefBefore = api.signState.value
    state.scrollTop = 126 // 126 / 2000 = 0.063 -> 0.06
    main.dispatchEvent(new Event('scroll'))
    for (const [id, cb] of [...queuedFrames.entries()]) {
      queuedFrames.delete(id)
      cb(48)
    }
    expect(api.signState.value).toBe(signRefBefore)

    wrapper.unmount()
  })

  it('cancels pending scroll RAF on collapse detach and on unmount', () => {
    setMockRoute({ path: '/' })
    localStorage.setItem(MASCOT_PREFS_KEY, JSON.stringify({ collapsed: false }))
    const { main, state } = createAppContent([], {
      scrollHeight: 2000,
      clientHeight: 800,
      scrollTop: 0
    })

    let nextFrameId = 100
    const queuedFrames = new Map<number, FrameRequestCallback>()
    vi.mocked(window.requestAnimationFrame).mockImplementation((cb) => {
      const id = nextFrameId++
      queuedFrames.set(id, cb)
      return id
    })
    const cancelSpy = vi.mocked(window.cancelAnimationFrame).mockImplementation((id) => {
      queuedFrames.delete(id)
    })

    const { api, wrapper } = mountCompanion()
    const readsAfterMount = { ...state.reads }

    // Pending scroll frame is cancelled when collapsing (detaching scroll listener)
    state.scrollTop = 720
    main.dispatchEvent(new Event('scroll'))
    expect(queuedFrames.size).toBe(1)
    const firstFrameId = [...queuedFrames.keys()][0]!

    api.setCollapsed(true)
    expect(cancelSpy).toHaveBeenCalledWith(firstFrameId)
    expect(queuedFrames.size).toBe(0)
    expect(state.reads).toEqual(readsAfterMount)

    // Re-expand, schedule another scroll frame, and verify unmount cancels it
    api.setCollapsed(false)
    state.scrollTop = 840
    main.dispatchEvent(new Event('scroll'))
    expect(queuedFrames.size).toBe(1)
    const secondFrameId = [...queuedFrames.keys()][0]!

    wrapper.unmount()
    expect(cancelSpy).toHaveBeenCalledWith(secondFrameId)
    expect(queuedFrames.size).toBe(0)
  })

  it('skips querySelector on childless leaf elements in document.body while still detecting nested modals', async () => {
    setMockRoute({ path: '/' })
    createAppContent()
    const { api, wrapper } = mountCompanion()
    expect(api.workspaceHidden.value).toBe(false)

    // Inserting and removing childless leaf elements skips node.querySelector entirely
    const leafSpan = document.createElement('span')
    leafSpan.textContent = 'badge'
    const leafDiv = document.createElement('div')
    leafDiv.className = 'leaf-card'
    const leafSpanQuerySpy = vi.spyOn(leafSpan, 'querySelector')
    const leafDivQuerySpy = vi.spyOn(leafDiv, 'querySelector')

    document.body.appendChild(leafSpan)
    document.body.appendChild(leafDiv)
    await flushObserverAndFrames()

    leafSpan.remove()
    leafDiv.remove()
    await flushObserverAndFrames()

    expect(leafSpanQuerySpy).not.toHaveBeenCalled()
    expect(leafDivQuerySpy).not.toHaveBeenCalled()
    expect(api.workspaceHidden.value).toBe(false)

    // A childless <dialog open> matches via node.matches without calling querySelector
    const leafDialog = document.createElement('dialog')
    leafDialog.setAttribute('open', '')
    const leafDialogQuerySpy = vi.spyOn(leafDialog, 'querySelector')
    document.body.appendChild(leafDialog)
    await flushObserverAndFrames()

    expect(leafDialogQuerySpy).not.toHaveBeenCalled()
    expect(api.workspaceHidden.value).toBe(true)

    leafDialog.remove()
    await flushObserverAndFrames()
    expect(api.workspaceHidden.value).toBe(false)

    // A container with child elements still runs querySelector to detect nested modals
    const container = document.createElement('div')
    const nestedDialog = document.createElement('dialog')
    nestedDialog.setAttribute('open', '')
    container.appendChild(nestedDialog)
    const containerQuerySpy = vi.spyOn(container, 'querySelector')

    document.body.appendChild(container)
    await flushObserverAndFrames()

    expect(containerQuerySpy).toHaveBeenCalled()
    expect(api.workspaceHidden.value).toBe(true)

    container.remove()
    await flushObserverAndFrames()
    expect(api.workspaceHidden.value).toBe(false)

    wrapper.unmount()
  })
})
