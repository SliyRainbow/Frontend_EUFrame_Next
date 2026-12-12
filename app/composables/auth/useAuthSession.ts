import { computed, ref } from 'vue'
import { useNuxtApp, useRuntimeConfig, useState } from '#imports'
import type { AuthSessionDTO, AuthUserDTO, LoginRequestDTO, RegisterRequestDTO } from '../../services/auth/authService'
import { fetchCurrentSession, fetchWebSocketTicket, loginWithPassword, logoutSession, registerAccount } from '../../services/auth/authService'
import { publishSessionChange } from '../../services/auth/sessionEvents'

/** Cookie-backed session; state and cleanup hooks belong to the current Nuxt request/application. */
export const AUTH_SESSION_STORAGE_KEY = 'euframe_auth_session'
export const AUTH_BOOT_REFRESH_PENDING_KEY = 'auth-session-boot-refresh-pending'

/**
 * Tracks whether SSR detected an expired/absent access cookie alongside a valid `euframe_session_hint`
 * cookie, meaning client boot is actively performing silent refresh recovery before viewer identity settles.
 */
export function useBootRefreshPending() {
  return useState<boolean>(AUTH_BOOT_REFRESH_PENDING_KEY, () => false)
}
type LogoutHook = () => void
const sessionHooks = new WeakMap<object, Set<LogoutHook>>()

function useSessionHooks() {
  const app = useNuxtApp()
  let hooks = sessionHooks.get(app)
  if (!hooks) {
    hooks = new Set<LogoutHook>()
    sessionHooks.set(app, hooks)
  }
  return hooks
}

/** Register during setup, never at module import time. Also runs when the account or role changes. */
export function registerLogoutHook(hook: LogoutHook): () => void {
  const hooks = useSessionHooks()
  hooks.add(hook)
  return () => hooks.delete(hook)
}

function notifySessionHooks(hooks: Set<LogoutHook>) {
  for (const hook of hooks) {
    try { hook() } catch { /* Cleanup failure must not block a session change. */ }
  }
}

export function useAuthSession() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const currentUser = useState<AuthUserDTO | null>('auth-session-user', () => null)
  const authToken = useState<string | null>('auth-session-token', () => null)
  const revision = useState<number>('auth-session-revision', () => 0)
  /** Non-keyed concurrency epoch used to detect intervening session mutations during in-flight login or registration. */
  const mutationEpoch = useState<number>('auth-session-mutation-epoch', () => 0)
  const bootRefreshPending = useBootRefreshPending()
  const hooks = useSessionHooks()
  const committing = ref(false)
  let cachedSessionKey = `${revision.value}:${currentUser.value?.id ?? ''}:${currentUser.value?.role ?? ''}`
  const isAuthenticated = computed(() => currentUser.value !== null)
  const isBackoffice = computed(() => ['ADMIN', 'EDITOR'].includes(currentUser.value?.role ?? ''))
  const isAdmin = computed(() => currentUser.value?.role === 'ADMIN')
  // Changes even if a user logs out and logs back into the same account.
  const sessionKey = computed(() => {
    if (committing.value) return cachedSessionKey
    cachedSessionKey = `${revision.value}:${currentUser.value?.id ?? ''}:${currentUser.value?.role ?? ''}`
    return cachedSessionKey
  })

  /** Batches multi-ref session mutations so synchronous and post-flush `sessionKey` watchers fire once. */
  function commitSessionMutation(mutate: () => void) {
    void sessionKey.value
    committing.value = true
    try {
      mutate()
    } finally {
      committing.value = false
    }
  }

  function replaceUser(user: AuthUserDTO | null) {
    const changed = user?.id !== currentUser.value?.id || user?.role !== currentUser.value?.role
    if (!changed) {
      currentUser.value = user
      bootRefreshPending.value = false
      return
    }
    commitSessionMutation(() => {
      currentUser.value = user
      bootRefreshPending.value = false
      mutationEpoch.value += 1
      revision.value += 1
      authToken.value = null
    })
    notifySessionHooks(hooks)
  }

  async function fetchSession(): Promise<AuthUserDTO | null> {
    const expected = sessionKey.value
    try {
      const user = await fetchCurrentSession({ apiBase })
      if (sessionKey.value !== expected) return null
      replaceUser(user)
      return user
    } catch {
      // fetchCurrentSession returns null for an explicit authentication rejection.
      // An infrastructure or transport failure does not prove expiry.
      if (sessionKey.value !== expected) return null
      return currentUser.value
    }
  }

  async function synchronizeSession(externalChange = true): Promise<AuthUserDTO | null> {
    // A login/logout hint invalidates even a same-account re-login. Ordinary focus only
    // probes the server: unchanged identity must not reset forms, pagination or media.
    if (externalChange) {
      mutationEpoch.value += 1
      revision.value += 1
      authToken.value = null
      notifySessionHooks(hooks)
    }
    return fetchSession()
  }

  /**
   * Executes an authentication mutation (login or registration), resolves the authoritative
   * user profile (including role), and commits reactive session state in a single atomic step
   * so downstream `sessionKey` watchers trigger once on completion and zero times on failure.
   */
  async function establishSession(request: () => Promise<AuthSessionDTO>) {
    const attemptEpoch = ++mutationEpoch.value
    const baseRevision = revision.value
    const session = await request()
    if (mutationEpoch.value !== attemptEpoch || revision.value !== baseRevision) {
      throw new Error('Authentication session changed')
    }

    let resolvedUser = session.user
    try {
      const fresh = await fetchCurrentSession({ apiBase })
      if (mutationEpoch.value !== attemptEpoch || revision.value !== baseRevision) {
        throw new Error('Authentication session changed')
      }
      if (fresh) resolvedUser = fresh
    } catch (error) {
      if (mutationEpoch.value !== attemptEpoch || revision.value !== baseRevision) {
        throw new Error('Authentication session changed', { cause: error })
      }
      if (error instanceof Error && error.message === 'Authentication session changed') {
        throw error
      }
    }

    commitSessionMutation(() => {
      currentUser.value = resolvedUser
      bootRefreshPending.value = false
      authToken.value = null
      mutationEpoch.value += 1
      revision.value += 1
    })
    notifySessionHooks(hooks)
    publishSessionChange()
    return resolvedUser
  }

  function login(payload: LoginRequestDTO) {
    return establishSession(() => loginWithPassword(payload, { apiBase }))
  }

  function register(payload: RegisterRequestDTO) {
    return establishSession(() => registerAccount(payload, { apiBase }))
  }

  function invalidateSession() {
    commitSessionMutation(() => {
      mutationEpoch.value += 1
      revision.value += 1
      currentUser.value = null
      bootRefreshPending.value = false
      authToken.value = null
    })
    cleanupLegacyStorage()
    notifySessionHooks(hooks)
  }

  async function logout() {
    // Invalidate pending reads immediately, before waiting for the cookie-clearing request.
    invalidateSession()
    const expected = sessionKey.value
    try {
      await logoutSession({ apiBase })
      // Reads started during logout may still carry the old cookie. Invalidate them
      // after the response clears it, without superseding a newer session change.
      if (sessionKey.value === expected) {
        mutationEpoch.value += 1
        revision.value += 1
      }
      publishSessionChange()
      return true
    } catch { return false }
  }

  async function ensureWebSocketTicket(): Promise<string | null> {
    if (!isAuthenticated.value) return null
    const expected = sessionKey.value
    const ticket = await fetchWebSocketTicket({ apiBase })
    if (sessionKey.value !== expected) return null
    authToken.value = ticket
    return ticket
  }

  return {
    currentUser, authToken, sessionKey, bootRefreshPending, isAuthenticated, isBackoffice, isAdmin,
    isAdministrator: isAdmin, fetchSession, ensureWebSocketTicket,
    login, register, logout, synchronizeSession, invalidateSession
  }
}

function cleanupLegacyStorage() {
  if (typeof window === 'undefined') return
  try { window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY) } catch { /* Storage may be disabled. */ }
}
