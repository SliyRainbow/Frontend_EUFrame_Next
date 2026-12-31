import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { navigateTo, resetNuxtImportMocks, setMockRoute, useI18n, useSeoMeta } from '#imports'
import QqCompletePage from '../../../app/pages/auth/qq/complete.vue'

const synchronizeSession = vi.fn(async () => undefined)
const openAuthDialog = vi.fn()
const publishSessionChange = vi.fn()

vi.mock('../../../app/services/auth/sessionMutationLock', () => ({
  withSessionMutationLock: (operation: () => Promise<unknown>) => operation()
}))
vi.mock('../../../app/services/auth/sessionEvents', () => ({
  publishSessionChange: () => publishSessionChange()
}))
vi.mock('../../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => ({ synchronizeSession })
}))
vi.mock('../../../app/composables/auth/useAuthDialog', () => ({
  useAuthDialog: () => ({ openAuthDialog })
}))

const ticket = 'b'.repeat(64)

describe('QQ sign-in completion', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    synchronizeSession.mockClear()
    openAuthDialog.mockClear()
    publishSessionChange.mockClear()
    setMockRoute({ path: '/auth/qq/complete', query: { ticket, returnTo: '/account' } })
    window.history.replaceState({}, '', `/auth/qq/complete?ticket=${ticket}`)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('registers a localized reactive page title alongside noindex and no-referrer metadata', async () => {
    vi.stubGlobal('$fetch', vi.fn().mockResolvedValue({ data: { id: '42' } }))
    const { setLocale } = useI18n()
    mount(QqCompletePage)

    expect(useSeoMeta).toHaveBeenCalledTimes(1)
    const meta = useSeoMeta.mock.calls[0]?.[0] as {
      title?: () => string
      robots?: string
      referrer?: string
    }
    expect(meta.robots).toBe('noindex,nofollow')
    expect(meta.referrer).toBe('no-referrer')
    expect(typeof meta.title).toBe('function')
    expect(meta.title?.()).toBe('QQ 登录')

    setLocale('en-US')
    expect(meta.title?.()).toBe('QQ Sign In')

    await flushPromises()
  })

  it('strips the ticket from history, exchanges it, and navigates to returnTo', async () => {
    const fetcher = vi.fn().mockResolvedValue({ data: { id: '42' } })
    vi.stubGlobal('$fetch', fetcher)
    mount(QqCompletePage)
    await flushPromises()

    expect(window.location.search).toBe('')
    expect(fetcher).toHaveBeenCalledWith('/api/v1/auth/qq/complete', expect.objectContaining({
      method: 'POST',
      credentials: 'include',
      headers: { 'X-EUFrame-CSRF': '1' },
      body: { ticket }
    }))
    expect(synchronizeSession).toHaveBeenCalledTimes(1)
    expect(publishSessionChange).toHaveBeenCalledTimes(1)
    expect(navigateTo).toHaveBeenCalledWith('/account', { replace: true })
  })

  it('keeps the localized title active and offers login recovery when exchange fails', async () => {
    vi.stubGlobal('$fetch', vi.fn().mockRejectedValue(new Error('expired')))
    const page = mount(QqCompletePage)
    await flushPromises()

    const meta = useSeoMeta.mock.calls[0]?.[0] as { title?: () => string }
    expect(meta.title?.()).toBe('QQ 登录')
    expect(page.text()).toContain('登录状态已过期，请重新登录')

    await page.get('button').trigger('click')
    expect(openAuthDialog).toHaveBeenCalledWith('login')
    expect(navigateTo).not.toHaveBeenCalled()
  })
})
