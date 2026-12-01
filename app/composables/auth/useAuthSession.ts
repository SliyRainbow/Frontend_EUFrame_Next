import { computed } from 'vue'
import { useNuxtApp, useRuntimeConfig, useState } from '#imports'
import type { AuthSessionDTO, AuthUserDTO, LoginRequestDTO, RegisterRequestDTO } from '../../services/auth/auth-service'
import { fetchCurrentSession, fetchWebSocketTicket, loginWithPassword, logoutSession, registerAccount } from '../../services/auth/auth-service'
import { publishSessionChange } from '../../services/auth/session-events'

/** Cookie-backed session; state and cleanup hooks belong to the current Nuxt request/application. */
export const AUTH_SESSION_STORAGE_KEY = 'euframe_auth_session'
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
  const hooks = useSessionHooks()
  const isAuthenticated = computed(() => currentUser.value !== null)
  const isBackoffice = computed(() => ['ADMIN', 'EDITOR'].includes(currentUser.value?.role ?? ''))
  const isAdmin = computed(() => currentUser.value?.role === 'ADMIN')
  // Changes even if a user logs out and logs back into the same account.
  const sessionKey = computed(() => `${revision.value}:${currentUser.value?.id ?? ''}:${currentUser.value?.role ?? ''}`)

  function replaceUser(user: AuthUserDTO | null) {
    const changed = user?.id !== currentUser.value?.id || user?.role !== currentUser.value?.role
    currentUser.value = user
    if (changed) {
      revision.value += 1
      authToken.value = null
      notifySessionHooks(hooks)
    }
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
      revision.value += 1
      authToken.value = null
      notifySessionHooks(hooks)
    }
    return fetchSession()
  }

  async function refreshUserFromServer() {
    const expected = sessionKey.value
    try {
      const fresh = await fetchCurrentSession({ apiBase })
      if (sessionKey.value !== expected) return false
      if (fresh) replaceUser(fresh)
      return true
    } catch {
      return sessionKey.value === expected
    }
  }

  async function establishSession(request: () => Promise<AuthSessionDTO>) {
    const attempt = ++revision.value
    const session = await request()
    if (revision.value !== attempt) throw new Error('Authentication session changed')
    replaceUser(session.user)
    authToken.value = null
    if (!await refreshUserFromServer()) throw new Error('Authentication session changed')
    publishSessionChange()
    return session.user
  }

  function login(payload: LoginRequestDTO) {
    return establishSession(() => loginWithPassword(payload, { apiBase }))
  }

  function register(payload: RegisterRequestDTO) {
    return establishSession(() => registerAccount(payload, { apiBase }))
  }

  function invalidateSession() {
    revision.value += 1
    currentUser.value = null
    authToken.value = null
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
      if (sessionKey.value === expected) revision.value += 1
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
    currentUser, authToken, sessionKey, isAuthenticated, isBackoffice, isAdmin,
    isAdministrator: isAdmin, fetchSession, ensureWebSocketTicket,
    login, register, logout, synchronizeSession, invalidateSession
  }
}

function cleanupLegacyStorage() {
  if (typeof window === 'undefined') return
  try { window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY) } catch { /* Storage may be disabled. */ }
}
