/**
 * useAuthSession 单测：覆盖 cookie-based 鉴权下的会话管理。
 *
 * 关键变化（vs 旧 localStorage 版本）：
 * - 鉴权 token 由 HttpOnly cookie 持有，前端读不到。useAuthSession 不再有 token 持久化。
 * - currentUser 在登录响应里写入；刷新页面后由 SSR plugin 透传 cookie 调 /api/v1/me/profile 重填。
 * - logout 调后端 /api/v1/auth/logout 让后端清 cookie；前端只清内存 user。
 * - isAuthenticated = currentUser !== null（不再依赖 token，token 只对 WS 有意义）。
 *
 * 模块级单例：每个用例 vi.resetModules() + 清 useState 拿到 fresh state。
 */
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import type {
  AuthSessionDTO,
  AuthUserDTO,
  LoginRequestDTO,
  RegisterRequestDTO
} from '../../app/services/auth/authService'
import { resetNuxtImportMocks } from '#imports'

function makeUser(overrides: Partial<AuthUserDTO> = {}): AuthUserDTO {
  return {
    id: '42',
    nickname: 'demo',
    email: 'demo@example.com',
    avatarGradient: 'from-blue-200 to-amber-100',
    avatarUrl: '',
    username: 'demo',
    role: 'USER',
    ...overrides
  }
}

function makeSession(overrides: Partial<AuthSessionDTO> = {}): AuthSessionDTO {
  return {
    user: makeUser(),
    ...overrides
  }
}

type StubControl = {
  loginWithPassword: Mock<(payload: LoginRequestDTO) => unknown>
  registerAccount: Mock<(payload: RegisterRequestDTO) => unknown>
  fetchCurrentSession: Mock<() => unknown>
  logoutSession: Mock<() => unknown>
  fetchWebSocketTicket: Mock<() => unknown>
}
const stubKey = Symbol.for('useAuthSessionTestStubs')
function getStubs(): StubControl {
  return (globalThis as Record<symbol, unknown>)[stubKey] as StubControl
}

vi.mock('../../app/services/auth/authService', () => ({
  loginWithPassword: (payload: LoginRequestDTO) => getStubs().loginWithPassword(payload),
  registerAccount: (payload: RegisterRequestDTO) => getStubs().registerAccount(payload),
  fetchCurrentSession: () => getStubs().fetchCurrentSession(),
  logoutSession: () => getStubs().logoutSession(),
  fetchWebSocketTicket: () => getStubs().fetchWebSocketTicket()
}))

beforeEach(() => {
  ;(globalThis as Record<symbol, unknown>)[stubKey] = {
    loginWithPassword: vi.fn(),
    registerAccount: vi.fn(),
    fetchCurrentSession: vi.fn(),
    logoutSession: vi.fn().mockResolvedValue(undefined),
    fetchWebSocketTicket: vi.fn()
  } satisfies StubControl
  window.localStorage.clear()
  resetNuxtImportMocks()
  vi.resetModules()
})

afterEach(() => {
  window.localStorage.clear()
})

describe('useAuthSession', () => {
  it('starts unauthenticated when no SSR-provided session', async () => {
    const { useAuthSession } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    expect(session.currentUser.value).toBeNull()
    expect(session.authToken.value).toBeNull()
    expect(session.isAuthenticated.value).toBe(false)
  })

  it('isAuthenticated derives only from currentUser (token is not required for REST)', async () => {
    const { useAuthSession } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    expect(session.isAuthenticated.value).toBe(false)

    session.currentUser.value = makeUser()
    expect(session.isAuthenticated.value).toBe(true)

    // token 单独存在但 user 为 null 时不算登录
    session.currentUser.value = null
    session.authToken.value = 'orphan-token'
    expect(session.isAuthenticated.value).toBe(false)
  })

  it('separates administrator and reviewer backoffice permissions', async () => {
    const { useAuthSession } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()

    session.currentUser.value = makeUser({ role: 'EDITOR' })
    expect(session.isBackoffice.value).toBe(true)
    expect(session.isAdministrator.value).toBe(false)

    session.currentUser.value = makeUser({ role: 'ADMIN' })
    expect(session.isBackoffice.value).toBe(true)
    expect(session.isAdministrator.value).toBe(true)

    session.currentUser.value = makeUser({ role: 'MERCHANT' })
    expect(session.isBackoffice.value).toBe(false)
  })

  it('login fills user and clears any stale WS ticket', async () => {
    getStubs().loginWithPassword.mockResolvedValueOnce(makeSession({ user: makeUser({ nickname: 'zoe' }) }))

    const { useAuthSession, AUTH_SESSION_STORAGE_KEY } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    session.authToken.value = 'old-ws-ticket'
    const user = await session.login({ account: 'zoe', password: 'pw' })

    expect(user.nickname).toBe('zoe')
    expect(session.currentUser.value?.nickname).toBe('zoe')
    expect(session.authToken.value).toBeNull()
    expect(session.isAuthenticated.value).toBe(true)
    // 关键：不再写 localStorage（token 由 HttpOnly cookie 管理）
    expect(window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toBeNull()
  })

  it('waits for the authoritative role refresh before resolving login', async () => {
    getStubs().loginWithPassword.mockResolvedValueOnce(makeSession({ user: makeUser({ role: '' }) }))
    getStubs().fetchCurrentSession.mockResolvedValueOnce(makeUser({ role: 'ADMIN' }))

    const { useAuthSession } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()

    await session.login({ account: 'admin', password: 'pw' })

    expect(session.currentUser.value?.role).toBe('ADMIN')
  })

  it('commits sessionKey atomically once after role resolution and never mutates sessionKey before login settles or on failure', async () => {
    const { watch } = await import('vue')
    let resolveLogin!: (value: AuthSessionDTO) => void
    let resolveProfile!: (value: AuthUserDTO) => void
    getStubs().loginWithPassword
      .mockRejectedValueOnce(new Error('bad credentials'))
      .mockImplementationOnce(() => new Promise((resolve) => { resolveLogin = resolve }))
    getStubs().fetchCurrentSession
      .mockImplementationOnce(() => new Promise((resolve) => { resolveProfile = resolve }))

    const { useAuthSession } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    const observedKeys: string[] = []
    const stop = watch(session.sessionKey, (key) => { observedKeys.push(key) }, { flush: 'sync' })

    try {
      // 登录失败不得改动 sessionKey，避免触发背景首页无效清空重拉
      await expect(session.login({ account: 'x', password: 'bad' })).rejects.toThrow('bad credentials')
      expect(observedKeys).toEqual([])

      // 登录与资料角色补全在途期间保持 sessionKey 稳定，完成后一次性原子提交
      const pendingLogin = session.login({ account: 'member', password: 'ok' })
      expect(observedKeys).toEqual([])

      resolveLogin(makeSession({ user: makeUser({ id: '42', role: '' }) }))
      await Promise.resolve()
      await Promise.resolve()
      expect(observedKeys).toEqual([])

      resolveProfile(makeUser({ id: '42', role: 'USER' }))
      await pendingLogin
      expect(observedKeys).toEqual(['1:42:USER'])
    } finally {
      stop()
    }
  })

  it('does not modify state when login throws', async () => {
    getStubs().loginWithPassword.mockRejectedValueOnce(new Error('bad credentials'))

    const { useAuthSession } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()

    await expect(session.login({ account: 'x', password: 'y' })).rejects.toThrow('bad credentials')
    expect(session.currentUser.value).toBeNull()
    expect(session.authToken.value).toBeNull()
    expect(session.isAuthenticated.value).toBe(false)
  })

  it('register mirrors login behavior and leaves authToken reserved for WS tickets', async () => {
    getStubs().registerAccount.mockResolvedValueOnce(makeSession({ user: makeUser({ id: '99' }) }))

    const { useAuthSession, AUTH_SESSION_STORAGE_KEY } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    await session.register({ username: 'new', email: 'n@e.com', password: 'pw' })

    expect(session.authToken.value).toBeNull()
    expect(session.currentUser.value?.id).toBe('99')
    expect(window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toBeNull()
  })

  it('ensureWebSocketTicket fetches and stores only the short-lived ticket', async () => {
    getStubs().fetchWebSocketTicket.mockResolvedValueOnce('ws-ticket')
    const { useAuthSession } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    session.currentUser.value = makeUser()

    await expect(session.ensureWebSocketTicket()).resolves.toBe('ws-ticket')
    expect(session.authToken.value).toBe('ws-ticket')
  })

  it('ensureWebSocketTicket clears a stale ticket when refresh fails', async () => {
    getStubs().fetchWebSocketTicket.mockResolvedValueOnce(null)
    const { useAuthSession } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    session.currentUser.value = makeUser()
    session.authToken.value = 'stale-ticket'

    await expect(session.ensureWebSocketTicket()).resolves.toBeNull()
    expect(session.authToken.value).toBeNull()
  })

  it('fetchSession populates currentUser from /api/v1/me/profile', async () => {
    getStubs().fetchCurrentSession.mockResolvedValueOnce(makeUser({ id: '7', nickname: 'restored' }))

    const { useAuthSession } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    const user = await session.fetchSession()

    expect(user?.id).toBe('7')
    expect(session.isAuthenticated.value).toBe(true)
    expect(session.currentUser.value?.nickname).toBe('restored')
  })

  it('keeps the session scope and socket ticket during an ordinary same-account check', async () => {
    const { useAuthSession, registerLogoutHook } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    session.currentUser.value = makeUser()
    session.authToken.value = 'current-ticket'
    const key = session.sessionKey.value
    const reset = vi.fn()
    registerLogoutHook(reset)
    getStubs().fetchCurrentSession.mockResolvedValueOnce(makeUser({ nickname: 'updated nickname' }))

    await session.synchronizeSession(false)

    expect(session.sessionKey.value).toBe(key)
    expect(session.authToken.value).toBe('current-ticket')
    expect(session.currentUser.value?.nickname).toBe('updated nickname')
    expect(reset).not.toHaveBeenCalled()
  })

  it('retains page state when a focus check fails, and invalidates on a real external change', async () => {
    const { useAuthSession } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    session.currentUser.value = makeUser()
    const key = session.sessionKey.value
    getStubs().fetchCurrentSession.mockRejectedValueOnce(new Error('offline'))
    await session.synchronizeSession(false)
    expect(session.sessionKey.value).toBe(key)
    getStubs().fetchCurrentSession.mockResolvedValueOnce(makeUser())
    const pending = session.synchronizeSession()
    expect(session.sessionKey.value).not.toBe(key)
    await pending
  })

  it('fetchSession returns null on session expiry without throwing', async () => {
    getStubs().fetchCurrentSession.mockResolvedValueOnce(null)

    const { useAuthSession } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    session.currentUser.value = makeUser() // 假装本来登录
    const result = await session.fetchSession()

    expect(result).toBeNull()
    expect(session.currentUser.value).toBeNull()
  })

  it('does not let a delayed session response restore a logged-out user', async () => {
    let complete!: (value: AuthUserDTO | null) => void
    getStubs().fetchCurrentSession.mockImplementationOnce(() => new Promise((resolve) => { complete = resolve }))
    const { useAuthSession } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    session.currentUser.value = makeUser()
    const pending = session.fetchSession()
    await session.logout()
    complete(makeUser({ id: '99' }))
    await expect(pending).resolves.toBeNull()
    expect(session.currentUser.value).toBeNull()
  })

  it('logout calls backend, clears state, and cleans legacy localStorage', async () => {
    const { useAuthSession, AUTH_SESSION_STORAGE_KEY } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    session.currentUser.value = makeUser()
    session.authToken.value = 'in-memory'
    // 模拟旧版本残留的 localStorage 数据
    window.localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify({ token: 'old' }))

    await session.logout()

    expect(getStubs().logoutSession).toHaveBeenCalledTimes(1)
    expect(session.currentUser.value).toBeNull()
    expect(session.authToken.value).toBeNull()
    expect(session.isAuthenticated.value).toBe(false)
    expect(window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toBeNull()
  })

  it('discards reads started during logout after the server clears the cookie', async () => {
    let completeLogout!: () => void
    let completeProfile!: (value: AuthUserDTO) => void
    getStubs().logoutSession.mockImplementationOnce(() => new Promise<void>((resolve) => { completeLogout = resolve }))
    getStubs().fetchCurrentSession.mockImplementationOnce(() => new Promise<AuthUserDTO>((resolve) => { completeProfile = resolve }))
    const { useAuthSession } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    session.currentUser.value = makeUser()

    const logout = session.logout()
    expect(session.currentUser.value).toBeNull()
    const profile = session.fetchSession()
    completeLogout()
    await expect(logout).resolves.toBe(true)
    completeProfile(makeUser())

    await expect(profile).resolves.toBeNull()
    expect(session.currentUser.value).toBeNull()
  })

  it('does not invalidate a newer login when an earlier logout response completes', async () => {
    let completeLogout!: () => void
    getStubs().logoutSession.mockImplementationOnce(() => new Promise<void>((resolve) => { completeLogout = resolve }))
    getStubs().loginWithPassword.mockResolvedValueOnce(makeSession({ user: makeUser({ id: '99' }) }))
    const { useAuthSession } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    session.currentUser.value = makeUser()

    const logout = session.logout()
    await session.login({ account: 'new-viewer', password: 'pw' })
    const key = session.sessionKey.value
    completeLogout()
    await logout

    expect(session.sessionKey.value).toBe(key)
    expect(session.currentUser.value?.id).toBe('99')
  })

  it('logout proceeds even if backend logout endpoint fails', async () => {
    getStubs().logoutSession.mockRejectedValueOnce(new Error('network down'))

    const { useAuthSession } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    session.currentUser.value = makeUser()

    await expect(session.logout()).resolves.toBe(false)
    expect(session.currentUser.value).toBeNull()
  })

  it('hydrate API is a no-op (kept for backward compatibility)', async () => {
    const { useAuthSession } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    expect(session.isAuthenticated.value).toBe(false)
  })

  it('logout fires registered hooks (used by other singletons to reset state)', async () => {
    const { useAuthSession, registerLogoutHook } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    const hook = vi.fn()
    const unregister = registerLogoutHook(hook)

    await session.logout()
    expect(hook).toHaveBeenCalledTimes(1)

    unregister()
    await session.logout()
    expect(hook).toHaveBeenCalledTimes(1)
  })

  it('isolates logout hook errors from the main logout flow', async () => {
    const { useAuthSession, registerLogoutHook } = await import('../../app/composables/auth/useAuthSession')
    const session = useAuthSession()
    const goodHook = vi.fn()
    registerLogoutHook(() => { throw new Error('boom') })
    registerLogoutHook(goodHook)

    await expect(session.logout()).resolves.toBe(true)
    expect(goodHook).toHaveBeenCalledTimes(1)
    expect(session.isAuthenticated.value).toBe(false)
  })
})
