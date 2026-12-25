import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { navigateTo, resetNuxtImportMocks, useNuxtApp } from '#imports'
import auth from '../../app/middleware/auth'
import backoffice from '../../app/middleware/backoffice'
import administrator from '../../app/middleware/administrator'
import { useAuthDialog } from '../../app/composables/auth/useAuthDialog'

const authorization = vi.hoisted(() => ({ authenticated: false, backoffice: false, administrator: false }))
vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => ({
    isAuthenticated: ref(authorization.authenticated),
    isBackoffice: ref(authorization.backoffice),
    isAdministrator: ref(authorization.administrator)
  })
}))

describe('route authorization', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useNuxtApp().isHydrating = false
    useAuthDialog().closeAuthDialog()
    Object.assign(authorization, { authenticated: false, backoffice: false, administrator: false })
  })

  const to = { path: '/account/security', fullPath: '/account/security?tab=password' } as Parameters<typeof auth>[0]
  const fromHome = { path: '/', fullPath: '/' } as Parameters<typeof auth>[1]

  it('opens the login dialog in place and aborts navigation during in-app guest transitions', () => {
    const result = auth(to, fromHome)
    expect(result).toBe(false)
    expect(useAuthDialog().authDialog.value).toEqual({
      open: true,
      mode: 'login',
      redirect: to.fullPath
    })
    expect(navigateTo).not.toHaveBeenCalled()
  })

  it('redirects direct guest URL entry to the home landing route with auth query so protected shells never render', () => {
    auth(to, to)
    expect(navigateTo).toHaveBeenCalledWith(
      { path: '/', query: { auth: 'login', redirect: to.fullPath } },
      { replace: true }
    )

    vi.mocked(navigateTo).mockClear()
    const adminRoute = { path: '/admin/users', fullPath: '/admin/users' } as Parameters<typeof backoffice>[0]
    backoffice(adminRoute, adminRoute)
    expect(navigateTo).toHaveBeenCalledWith(
      { path: '/', query: { auth: 'login', redirect: '/admin/users' } },
      { replace: true }
    )
  })

  it('permits reviewers in the backoffice but denies administrator-only pages', () => {
    Object.assign(authorization, { authenticated: true, backoffice: true })
    backoffice(to, fromHome)
    expect(navigateTo).not.toHaveBeenCalled()
    administrator(to, fromHome)
    expect(navigateTo).toHaveBeenCalledWith('/admin')
  })

  it('rejects an ordinary signed-in user from the backoffice', () => {
    authorization.authenticated = true
    backoffice(to, fromHome)
    expect(navigateTo).toHaveBeenCalledWith('/')
  })
})
