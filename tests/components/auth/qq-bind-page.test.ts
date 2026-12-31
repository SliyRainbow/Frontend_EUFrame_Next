import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { navigateTo, resetNuxtImportMocks, setMockRoute, useI18n, useSeoMeta } from '#imports'
import QqBindPage from '../../../app/pages/auth/qq/bind.vue'

vi.mock('../../../app/services/auth/sessionMutationLock', () => ({
  withSessionMutationLock: (operation: () => Promise<unknown>) => operation()
}))
vi.mock('../../../app/services/auth/sessionEvents', () => ({ publishSessionChange: vi.fn() }))

const ticket = 'a'.repeat(64)

describe('QQ account binding', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    setMockRoute({ path: '/auth/qq/bind', query: { ticket, returnTo: '/account' } })
    window.history.replaceState({}, '', `/auth/qq/bind?ticket=${ticket}`)
  })

  afterEach(() => { vi.restoreAllMocks() })

  it('removes the ticket from history and submits it once with browser CSRF protection', async () => {
    let finish!: (value: unknown) => void
    const fetcher = vi.fn(() => new Promise((resolve) => { finish = resolve }))
    vi.stubGlobal('$fetch', fetcher)
    const page = mount(QqBindPage)
    expect(window.location.search).toBe('')
    await page.get('[data-testid="qq-bind-account"]').setValue('pony')
    await page.get('[data-testid="qq-bind-password"]').setValue('Password1234')
    await page.get('form').trigger('submit')
    await page.get('form').trigger('submit')

    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher).toHaveBeenCalledWith('/api/v1/auth/qq/bind', expect.objectContaining({
      method: 'POST', credentials: 'include', headers: { 'X-EUFrame-CSRF': '1' },
      body: { ticket, account: 'pony', password: 'Password1234' }
    }))
    finish({ data: { id: '42' } })
    await flushPromises()
    expect(navigateTo).toHaveBeenCalledWith('/account', { external: true, replace: true })
    expect((page.get('[data-testid="qq-bind-password"]').element as HTMLInputElement).value).toBe('')
  })

  it('shows a localized failure without exposing transport URLs or leaving the password in the form', async () => {
    vi.stubGlobal('$fetch', vi.fn().mockRejectedValue(new Error(`POST /api/v1/auth/qq/bind?ticket=${ticket}: fetch failed`)))
    const page = mount(QqBindPage)
    await page.get('[data-testid="qq-bind-account"]').setValue('pony')
    await page.get('[data-testid="qq-bind-password"]').setValue('Password1234')
    await page.get('form').trigger('submit')
    await flushPromises()

    expect(page.get('[role="alert"]').text()).toBe('绑定凭证无效或已过期，请重新发起 QQ 登录。')
    expect(page.text()).not.toContain(ticket)
    expect(navigateTo).not.toHaveBeenCalled()
    expect((page.get('[data-testid="qq-bind-password"]').element as HTMLInputElement).value).toBe('')
  })

  it('rejects a missing ticket before sending credentials', async () => {
    setMockRoute({ path: '/auth/qq/bind', query: {} })
    const fetcher = vi.fn()
    vi.stubGlobal('$fetch', fetcher)
    const page = mount(QqBindPage)
    expect(page.get('[data-testid="qq-bind-submit"]').attributes('disabled')).toBeDefined()
    await page.get('form').trigger('submit')
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('registers a localized reactive page title alongside noindex and no-referrer metadata', () => {
    const { setLocale } = useI18n()
    mount(QqBindPage)

    expect(useSeoMeta).toHaveBeenCalledTimes(1)
    const meta = useSeoMeta.mock.calls[0]?.[0] as {
      title?: () => string
      robots?: string
      referrer?: string
    }
    expect(meta.robots).toBe('noindex,nofollow')
    expect(meta.referrer).toBe('no-referrer')
    expect(typeof meta.title).toBe('function')
    expect(meta.title?.()).toBe('绑定 QQ 到已有账号')

    setLocale('en-US')
    expect(meta.title?.()).toBe('Bind QQ to an existing account')
  })
})
