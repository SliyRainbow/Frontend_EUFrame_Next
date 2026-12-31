import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, reactive, type EffectScope } from 'vue'
import { useAuthSession, registerLogoutHook } from '../../app/composables/auth/useAuthSession'
import { useAdminReportBadge } from '../../app/composables/admin/useAdminReportBadge'
import { useMediaAssetAccess } from '../../app/composables/media/useMediaAssetAccess'
import { useCurrentUserProfile } from '../../app/composables/user/useCurrentUserProfile'
import { useNavigationHistory } from '../../app/composables/ui/useNavigationHistory'
import { useSiteSettings } from '../../app/composables/system/useSiteSettings'
import type { AuthUserDTO } from '../../app/services/auth/authService'
import type { UserProfileVO } from '../../app/features/user/api/profile'
import type { MediaAssetAccess } from '../../app/features/media/model/asset'

interface TestApp { state: Record<string, unknown> }
const runtime = vi.hoisted(() => ({ app: { state: {} } as TestApp }))
const api = vi.hoisted(() => ({
  media: vi.fn(), summary: vi.fn(), profile: vi.fn(), update: vi.fn(), settings: vi.fn(),
  session: vi.fn(), login: vi.fn(), logout: vi.fn(), ticket: vi.fn()
}))

// Like Nuxt, each useState call returns a new toRef wrapper over the same payload property.
vi.mock('#imports', async () => {
  const { ref, toRef } = await import('vue')
  return {
    useI18n: () => ({ t: (key: string) => key, locale: ref('zh-CN') }),
    useNuxtApp: () => runtime.app,
    useRuntimeConfig: () => ({ public: { apiBase: '/backend' } }),
    useState: <T>(key: string, init?: () => T) => {
      if (!(key in runtime.app.state)) runtime.app.state[key] = init?.()
      return toRef(runtime.app.state, key)
    }
  }
})
vi.mock('../../app/features/media/api/assets', () => ({ getMediaAssetAccess: api.media }))
vi.mock('../../app/features/moderation/api/reportAdmin', () => ({ fetchAdminReportSummary: api.summary }))
vi.mock('../../app/features/system/api/siteSettings', () => ({ fetchPublicSiteSettings: api.settings }))
vi.mock('../../app/features/user/api/profile', () => ({ fetchCurrentUserProfile: api.profile, updateUserProfile: api.update }))
vi.mock('../../app/services/auth/authService', () => ({
  fetchCurrentSession: api.session, loginWithPassword: api.login, logoutSession: api.logout,
  fetchWebSocketTicket: api.ticket, registerAccount: vi.fn(), requestPasswordReset: vi.fn()
}))

const scopes: EffectScope[] = []
function app(): TestApp { return { state: reactive({}) } }
function within<T>(application: TestApp, action: () => T): T {
  runtime.app = application
  const scope = effectScope()
  scopes.push(scope)
  return scope.run(action)!
}
function user(id = '42', role = 'ADMIN'): AuthUserDTO {
  return { id, role, username: 'user', nickname: 'User', email: '', avatarUrl: '', avatarGradient: '' }
}
function profile(id = '42'): UserProfileVO {
  return { id, nickname: 'User', avatar: null, banner: null, bio: null, ipLocation: null,
    role: 'ADMIN', createdAt: '', level: 1, experience: 0, balance: 999, email: 'private@example.test' }
}
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}
const access = (label: string): MediaAssetAccess => ({
  url: 'https://cdn.example/' + label, expiresAt: '2099-01-01T00:00:00Z',
  method: 'GET', headers: {}, credentials: 'omit'
})

beforeEach(() => {
  runtime.app = app()
  Object.values(api).forEach(mock => mock.mockReset())
  api.logout.mockResolvedValue(undefined)
  window.sessionStorage.clear()
})
afterEach(() => {
  scopes.splice(0).forEach(scope => scope.stop())
  window.sessionStorage.clear()
})

describe('Nuxt request and authentication session boundaries', () => {
  it('shares media requests inside one app and isolates two SSR app instances, even for the same user', async () => {
    const firstApp = app(), secondApp = app()
    const first = within(firstApp, () => { useAuthSession().currentUser.value = user(); return useMediaAssetAccess() })
    const duplicate = within(firstApp, () => useMediaAssetAccess())
    const second = within(secondApp, () => { useAuthSession().currentUser.value = user(); return useMediaAssetAccess() })
    const pendingA = deferred<MediaAssetAccess>(), pendingB = deferred<MediaAssetAccess>()
    api.media.mockReturnValueOnce(pendingA.promise).mockReturnValueOnce(pendingB.promise)
    const a = first.resolve('asset'), same = duplicate.resolve('asset'), b = second.resolve('asset')
    expect(api.media).toHaveBeenCalledTimes(2)
    pendingA.resolve(access('a')); pendingB.resolve(access('b'))
    expect(await a).toContain('/a')
    expect(await same).toContain('/a')
    expect(await b).toContain('/b')
    expect(first.peek('asset')).toContain('/a')
    expect(second.peek('asset')).toContain('/b')
    expect(Object.values(firstApp.state)).not.toContainEqual(expect.objectContaining({ url: access('a').url }))
  })

  it('rejects old signed URLs after logout, including when another account already made a new request', async () => {
    const application = app()
    const session = within(application, () => useAuthSession())
    session.currentUser.value = user()
    const media = within(application, () => useMediaAssetAccess())
    const old = deferred<MediaAssetAccess>()
    api.media.mockReturnValueOnce(old.promise).mockResolvedValueOnce(access('new'))
    const pending = media.resolve('asset').catch(reason => reason)
    await session.logout()
    session.currentUser.value = user('77')
    expect(await media.resolve('asset')).toContain('/new')
    old.resolve(access('old'))
    expect(await pending).toBeInstanceOf(Error)
    expect(media.url.value).toContain('/new')
    expect(media.peek('asset')).toContain('/new')
  })

  it('clears one media view without removing capabilities shared by the application', async () => {
    const media = within(runtime.app, () => useMediaAssetAccess())
    const pending = deferred<MediaAssetAccess>()
    api.media.mockReturnValueOnce(pending.promise)
    const response = media.resolve('asset').catch(reason => reason)
    media.clear()
    pending.resolve(access('shared'))
    expect(await response).toContain('/shared')
    expect(media.url.value).toBeNull()
    const other = within(runtime.app, () => useMediaAssetAccess())
    expect(other.peek('asset')).toContain('/shared')
  })

  it('bounds retained media capabilities', async () => {
    api.media.mockImplementation(async (id: string) => access(id))
    const media = within(runtime.app, () => useMediaAssetAccess())
    for (let i = 0; i < 130; i += 1) await media.resolve(String(i))
    expect(media.peek('0')).toBeNull()
    expect(media.peek('129')).toContain('/129')
  })

  it('deduplicates badge loads using the app identity, and discards an old administrator response', async () => {
    const application = app()
    const session = within(application, () => useAuthSession())
    session.currentUser.value = user()
    const badge = within(application, () => useAdminReportBadge())
    const other = within(application, () => useAdminReportBadge())
    const old = deferred<{ openTotal: number }>()
    api.summary.mockReturnValueOnce(old.promise).mockResolvedValueOnce({ openTotal: 2 })
    const a = badge.ensureLoaded(), b = other.ensureLoaded()
    expect(api.summary).toHaveBeenCalledTimes(1)
    await session.logout()
    session.currentUser.value = user('77', 'EDITOR')
    await other.ensureLoaded()
    old.resolve({ openTotal: 99 })
    await Promise.all([a, b])
    expect(badge.openTotal.value).toBe(2)
    expect(other.loaded.value).toBe(true)
    await session.logout()
    await badge.refresh()
    expect(api.summary).toHaveBeenCalledTimes(2)
    expect(badge.openTotal.value).toBe(0)
  })

  it('does not share badge data or scroll positions between SSR apps', async () => {
    const firstApp = app(), secondApp = app()
    api.summary.mockResolvedValueOnce({ openTotal: 9 }).mockResolvedValueOnce({ openTotal: 3 })
    const first = within(firstApp, () => {
      useAuthSession().currentUser.value = user()
      useNavigationHistory().recordScroll('/account', 900)
      return useAdminReportBadge()
    })
    const second = within(secondApp, () => {
      useAuthSession().currentUser.value = user('77')
      expect(useNavigationHistory().consumeScroll('/account')).toBeUndefined()
      return useAdminReportBadge()
    })
    await first.ensureLoaded(); await second.ensureLoaded()
    expect(first.openTotal.value).toBe(9)
    expect(second.openTotal.value).toBe(3)
    within(firstApp, () => expect(useNavigationHistory().consumeScroll('/account')).toBe(900))
  })

  it('isolates cleanup hooks by application despite new useState wrappers', async () => {
    const firstApp = app(), secondApp = app()
    const firstHook = vi.fn(), secondHook = vi.fn()
    const first = within(firstApp, () => { registerLogoutHook(firstHook); return useAuthSession() })
    within(secondApp, () => registerLogoutHook(secondHook))
    await first.logout()
    expect(firstHook).toHaveBeenCalledTimes(1)
    expect(secondHook).not.toHaveBeenCalled()
  })

  it('keeps a cached profile only for the current account and never repopulates it after logout', async () => {
    const application = app()
    const session = within(application, () => useAuthSession())
    session.currentUser.value = user('77')
    window.sessionStorage.setItem('euframe_profile_cache', JSON.stringify(profile('42')))
    const view = within(application, () => useCurrentUserProfile())
    expect(view.profile.value).toBeNull()
    expect(window.sessionStorage.length).toBe(0)
    const old = deferred<UserProfileVO>()
    api.profile.mockReturnValueOnce(old.promise)
    const request = view.load()
    await session.logout()
    old.resolve(profile('77'))
    expect(await request).toBeNull()
    expect(view.profile.value).toBeNull()
    expect(window.sessionStorage.length).toBe(0)
  })

  it('clears loaded sensitive profile fields on account switch without requiring autoLoad', async () => {
    const session = within(runtime.app, () => useAuthSession())
    session.currentUser.value = user()
    api.profile.mockResolvedValue(profile())
    const view = within(runtime.app, () => useCurrentUserProfile())
    await view.load()
    expect(view.profile.value?.balance).toBe(999)
    expect(window.sessionStorage.getItem('euframe_profile_cache')).not.toContain('private@example.test')
    session.currentUser.value = user('77')
    expect(view.profile.value).toBeNull()
    expect(window.sessionStorage.length).toBe(0)
  })

  it('does not install a late WebSocket ticket after logout and login to the same account', async () => {
    const session = within(runtime.app, () => useAuthSession())
    session.currentUser.value = user()
    const old = deferred<string>()
    api.ticket.mockReturnValueOnce(old.promise)
    const request = session.ensureWebSocketTicket()
    await session.logout()
    session.currentUser.value = user()
    old.resolve('old-ticket')
    expect(await request).toBeNull()
    expect(session.authToken.value).toBeNull()
  })

  it('shares a public settings request among consumers while keeping SSR applications separate', async () => {
    const firstApp = app(), secondApp = app()
    const first = within(firstApp, () => useSiteSettings())
    const duplicate = within(firstApp, () => useSiteSettings())
    const second = within(secondApp, () => useSiteSettings())
    const pending = deferred<object>()
    api.settings.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ site: { siteName: 'Second' } })
    const a = first.load(), b = duplicate.load(), c = second.load()
    expect(api.settings).toHaveBeenCalledTimes(2)
    pending.resolve({ site: { siteName: 'First' } })
    await Promise.all([a, b, c])
    expect(first.site.value.siteName).toBe('First')
    expect(duplicate.site.value.siteName).toBe('First')
    expect(second.site.value.siteName).toBe('Second')
  })

  it('retains the current account on an authentication infrastructure outage', async () => {
    const session = within(runtime.app, () => useAuthSession())
    session.currentUser.value = user()
    api.session.mockRejectedValue(new Error('unavailable'))
    expect((await session.fetchSession())?.id).toBe('42')
    expect(session.isAuthenticated.value).toBe(true)
  })
})
