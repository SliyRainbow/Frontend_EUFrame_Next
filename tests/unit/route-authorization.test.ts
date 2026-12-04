import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import { navigateTo, resetNuxtImportMocks } from '#imports'
import auth from '../../app/middleware/auth'
import admin from '../../app/middleware/admin'
import administrator from '../../app/middleware/administrator'
import { useAuthDialog } from '../../app/composables/auth/useAuthDialog'

const authorization = vi.hoisted(() => ({ authenticated: false, backoffice: false, administrator: false }))
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => ({
  isAuthenticated: ref(authorization.authenticated), isBackoffice: ref(authorization.backoffice), isAdministrator: ref(authorization.administrator)
}) }))

describe('route authorization', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useAuthDialog().closeAuthDialog()
    Object.assign(authorization, { authenticated: false, backoffice: false, administrator: false })
  })
  const route = { path: '/account/security', fullPath: '/account/security?tab=password' }
  it('opens the login dialog in place for guests and preserves the protected destination', () => {
    auth(route as Parameters<typeof auth>[0], route as Parameters<typeof auth>[1])
    expect(useAuthDialog().authDialog.value).toMatchObject({ open: true, mode: 'login', redirect: route.fullPath })
    expect(navigateTo).not.toHaveBeenCalled()
  })
  it('opens the login dialog for guests instead of leaving the backoffice entry', () => {
    admin(route as Parameters<typeof admin>[0], route as Parameters<typeof admin>[1])
    expect(useAuthDialog().authDialog.value).toMatchObject({ open: true, mode: 'login', redirect: route.fullPath })
    expect(navigateTo).not.toHaveBeenCalled()
  })
  it('permits reviewers in the backoffice but denies administrator-only pages', () => {
    Object.assign(authorization, { authenticated: true, backoffice: true })
    admin(route as Parameters<typeof admin>[0], route as Parameters<typeof admin>[1])
    expect(navigateTo).not.toHaveBeenCalled()
    administrator(route as Parameters<typeof administrator>[0], route as Parameters<typeof administrator>[1])
    expect(navigateTo).toHaveBeenCalledWith('/admin')
  })
  it('rejects an ordinary signed-in user from the backoffice', () => {
    authorization.authenticated = true
    admin(route as Parameters<typeof admin>[0], route as Parameters<typeof admin>[1])
    expect(navigateTo).toHaveBeenCalledWith('/')
  })
})
