import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { vi } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import AppTopbar from '../../../app/components/layout/AppTopbar.vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'
import { useMessageCenter } from '../../../app/composables/message/useMessageCenter'
import type { MessageFetcher } from '../../../app/features/message/api/messages'
import { useMessageCenterStore } from '../../../app/stores/messageCenter'

const global = {
  stubs: {
    UIcon: {
      props: ['name'],
      template: '<span :name="name" />'
    },
    NuxtLink: {
      template: '<a><slot /></a>'
    },
    TopbarSearch: {
      template: '<div />'
    },
    CheckInPopover: {
      template: '<div />'
    }
  }
}

function setDocumentVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state
  })
  document.dispatchEvent(new Event('visibilitychange'))
}

function setAuthenticated(authed: boolean) {
  const session = useAuthSession() as unknown as {
    authToken: { value: string | null }
    currentUser: { value: unknown }
  }
  if (authed) {
    session.authToken.value = 'test-token'
    session.currentUser.value = {
      id: '42',
      username: 'demo',
      nickname: 'Demo User',
      role: 'USER'
    }
  } else {
    session.authToken.value = null
    session.currentUser.value = null
  }
}

function createUnreadFetcher(count: number) {
  const spy = vi.fn(async () => ({ data: count }))
  return {
    spy,
    fetcher: spy as unknown as MessageFetcher
  }
}

describe('AppTopbar unread count polling', () => {
  const originalVisibilityDescriptor = Object.getOwnPropertyDescriptor(document, 'visibilityState')

  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
    resetNuxtImportMocks()
    setAuthenticated(false)
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible'
    })
  })

  afterEach(() => {
    setAuthenticated(false)
    if (originalVisibilityDescriptor) {
      Object.defineProperty(document, 'visibilityState', originalVisibilityDescriptor)
    } else {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: 'visible'
      })
    }
    vi.useRealTimers()
  })

  it('does not poll unread endpoints while realtime socket is connected', async () => {
    const { spy, fetcher } = createUnreadFetcher(3)
    useMessageCenter({ fetcher })
    const store = useMessageCenterStore()
    store.connected = true
    setAuthenticated(true)

    const wrapper = mount(AppTopbar, { global })
    try {
      await vi.advanceTimersByTimeAsync(180_000)
      await flushPromises()

      expect(spy).not.toHaveBeenCalled()
    } finally {
      wrapper.unmount()
    }
  })

  it('polls every 60 seconds as fallback when authenticated, disconnected, and visible', async () => {
    const { spy, fetcher } = createUnreadFetcher(5)
    useMessageCenter({ fetcher })
    const store = useMessageCenterStore()
    store.connected = false
    setAuthenticated(true)

    const wrapper = mount(AppTopbar, { global })
    try {
      await vi.advanceTimersByTimeAsync(59_999)
      expect(spy).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(1)
      await flushPromises()
      // refreshUnreadTotal() invokes 2 parallel unread endpoints (chat + notifications)
      expect(spy).toHaveBeenCalledTimes(2)

      await vi.advanceTimersByTimeAsync(60_000)
      await flushPromises()
      expect(spy).toHaveBeenCalledTimes(4)
    } finally {
      wrapper.unmount()
    }
  })

  it('stops polling when socket connects and resumes fallback polling when disconnected', async () => {
    const { spy, fetcher } = createUnreadFetcher(2)
    useMessageCenter({ fetcher })
    const store = useMessageCenterStore()
    store.connected = false
    setAuthenticated(true)

    const wrapper = mount(AppTopbar, { global })
    try {
      await vi.advanceTimersByTimeAsync(60_000)
      await flushPromises()
      expect(spy).toHaveBeenCalledTimes(2)

      store.connected = true
      await nextTick()

      await vi.advanceTimersByTimeAsync(120_000)
      await flushPromises()
      expect(spy).toHaveBeenCalledTimes(2)

      store.connected = false
      await nextTick()

      await vi.advanceTimersByTimeAsync(60_000)
      await flushPromises()
      expect(spy).toHaveBeenCalledTimes(4)
    } finally {
      wrapper.unmount()
    }
  })

  it('tears down timer when hidden and immediately refreshes + resumes polling when visible while disconnected', async () => {
    const { spy, fetcher } = createUnreadFetcher(1)
    useMessageCenter({ fetcher })
    const store = useMessageCenterStore()
    store.connected = false
    setAuthenticated(true)

    const wrapper = mount(AppTopbar, { global })
    try {
      setDocumentVisibility('hidden')
      await vi.advanceTimersByTimeAsync(180_000)
      await flushPromises()
      expect(spy).not.toHaveBeenCalled()

      setDocumentVisibility('visible')
      await flushPromises()
      expect(spy).toHaveBeenCalledTimes(2)

      await vi.advanceTimersByTimeAsync(60_000)
      await flushPromises()
      expect(spy).toHaveBeenCalledTimes(4)
    } finally {
      wrapper.unmount()
    }
  })

  it('does not refresh or start polling on visibility return while socket is connected', async () => {
    const { spy, fetcher } = createUnreadFetcher(1)
    useMessageCenter({ fetcher })
    const store = useMessageCenterStore()
    store.connected = true
    setAuthenticated(true)

    const wrapper = mount(AppTopbar, { global })
    try {
      setDocumentVisibility('hidden')
      await vi.advanceTimersByTimeAsync(60_000)
      setDocumentVisibility('visible')
      await flushPromises()
      await vi.advanceTimersByTimeAsync(60_000)
      await flushPromises()

      expect(spy).not.toHaveBeenCalled()
    } finally {
      wrapper.unmount()
    }
  })

  it('does not poll when unauthenticated and removes timer and visibility listener on unmount', async () => {
    const { spy, fetcher } = createUnreadFetcher(1)
    useMessageCenter({ fetcher })
    const store = useMessageCenterStore()
    store.connected = false
    setAuthenticated(false)

    const wrapper = mount(AppTopbar, { global })
    await vi.advanceTimersByTimeAsync(120_000)
    await flushPromises()
    expect(spy).not.toHaveBeenCalled()

    setAuthenticated(true)
    await nextTick()
    wrapper.unmount()

    setDocumentVisibility('hidden')
    setDocumentVisibility('visible')
    await vi.advanceTimersByTimeAsync(120_000)
    await flushPromises()
    expect(spy).not.toHaveBeenCalled()
  })
})
