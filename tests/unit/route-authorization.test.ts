import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import auth from '../../app/middleware/auth'
import admin from '../../app/middleware/admin'
import administrator from '../../app/middleware/administrator'

const authorization = vi.hoisted(() => ({ authenticated: false, backoffice: false, administrator: false }))
const navigate = vi.hoisted(() => vi.fn())
vi.mock('#imports', () => ({ defineNuxtRouteMiddleware: (handler: unknown) => handler, navigateTo: navigate }))
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => ({
  isAuthenticated: ref(authorization.authenticated), isBackoffice: ref(authorization.backoffice), isAdministrator: ref(authorization.administrator)
}) }))

describe('route authorization', () => {
  beforeEach(() => { navigate.mockClear(); Object.assign(authorization, { authenticated: false, backoffice: false, administrator: false }) })
  const route = { fullPath: '/account/security?tab=password' }
  it('preserves the protected destination for guests', () => {
    auth(route as Parameters<typeof auth>[0], route as Parameters<typeof auth>[1])
    expect(navigate).toHaveBeenCalledWith({ path: '/auth/login', query: { redirect: route.fullPath } })
  })
  it('permits reviewers in the backoffice but denies administrator-only pages', () => {
    Object.assign(authorization, { authenticated: true, backoffice: true })
    admin(route as Parameters<typeof admin>[0], route as Parameters<typeof admin>[1])
    expect(navigate).not.toHaveBeenCalled()
    administrator(route as Parameters<typeof administrator>[0], route as Parameters<typeof administrator>[1])
    expect(navigate).toHaveBeenCalledWith('/admin')
  })
  it('rejects an ordinary signed-in user from the backoffice', () => {
    authorization.authenticated = true
    admin(route as Parameters<typeof admin>[0], route as Parameters<typeof admin>[1])
    expect(navigate).toHaveBeenCalledWith('/')
  })
})
