import { navigateTo, resetNuxtImportMocks, setMockRoute, useNuxtApp, useRouter } from '#imports'
import { buildAuthLandingRoute, parseAuthModeQuery, useAuthDialog } from '../../app/composables/auth/useAuthDialog'

describe('authentication dialog state and protected route guards', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    const dialog = useAuthDialog()
    dialog.closeAuthDialog()
    dialog.dismissedPath.value = ''
  })

  afterEach(() => {
    useAuthDialog().closeAuthDialog()
    useNuxtApp().isHydrating = false
  })

  it('captures the current article and preserves its query when opening and switching dialog modes', () => {
    setMockRoute({ path: '/video/678', query: { episode: '2' } })
    const dialog = useAuthDialog()
    dialog.openAuthDialog('login')
    expect(dialog.authDialog.value.redirect).toBe('/video/678?episode=2')
    dialog.switchAuthMode('register')
    expect(dialog.authDialog.value).toMatchObject({
      open: true,
      mode: 'register',
      redirect: '/video/678?episode=2'
    })
    dialog.closeAuthDialog()
    expect(dialog.authDialog.value).toEqual({ open: false, mode: 'login', redirect: '' })
  })

  it.each(['https://evil.example', '//evil.example', '/%2f%2fevil.example', '/auth/qq/complete'])('rejects unsafe or internal auth callback destinations: %s', (redirect) => {
    setMockRoute({ path: '/community', query: {} })
    const dialog = useAuthDialog()
    dialog.openAuthDialog('login', { redirect })
    expect(['/community', '/']).toContain(dialog.authDialog.value.redirect)
  })

  it('uses explicit destinations and ignores unrelated redirect parameters on content routes', () => {
    setMockRoute({ path: '/community', query: { redirect: '/account' } })
    const dialog = useAuthDialog()
    dialog.openAuthDialog('login', { redirect: '/creator/new?type=FORUM' })
    expect(dialog.authDialog.value.redirect).toBe('/creator/new?type=FORUM')
    dialog.openAuthDialog()
    expect(dialog.authDialog.value.redirect).toBe('/community?redirect=%2Faccount')
  })

  it('parses valid auth mode query hints and strips them cleanly when the visitor dismisses the dialog', () => {
    expect(parseAuthModeQuery('login')).toBe('login')
    expect(parseAuthModeQuery('register')).toBe('register')
    expect(parseAuthModeQuery('forgot-password')).toBe('forgot-password')
    expect(parseAuthModeQuery('invalid')).toBeNull()

    setMockRoute({ path: '/', query: { auth: 'login', redirect: '/account/profile', sort: 'latest' } })
    const dialog = useAuthDialog()
    expect(dialog.syncRouteAuthQuery({ path: '/', query: { auth: 'login', redirect: '/account/profile' } }, false)).toBe(true)
    expect(dialog.authDialog.value).toEqual({
      open: true,
      mode: 'login',
      redirect: '/account/profile'
    })

    dialog.dismissAuthDialog()
    expect(dialog.authDialog.value.open).toBe(false)
    expect(dialog.dismissedPath.value).toBe('/?sort=latest')
    expect(useRouter().replace).toHaveBeenCalledWith({ path: '/', query: { sort: 'latest' } })
  })

  it('intercepts in-app SPA navigation in place while redirecting direct URL entry to the safe public landing route', () => {
    const dialog = useAuthDialog()

    // In-app SPA navigation from an already mounted page aborts navigation and opens AuthDialog in place
    const spaOutcome = dialog.guardProtectedRoute(
      { path: '/merchant/orders', fullPath: '/merchant/orders' },
      { fullPath: '/video' }
    )
    expect(spaOutcome).toBe(false)
    expect(dialog.authDialog.value).toEqual({
      open: true,
      mode: 'login',
      redirect: '/merchant/orders'
    })
    expect(navigateTo).not.toHaveBeenCalled()

    // Direct URL entry (hydrating or identical from/to) redirects safely without exposing protected shells
    dialog.closeAuthDialog()
    useNuxtApp().isHydrating = true
    dialog.guardProtectedRoute(
      { path: '/admin/users', fullPath: '/admin/users?page=2' },
      { fullPath: '/admin/users?page=2' }
    )
    expect(navigateTo).toHaveBeenCalledWith(
      buildAuthLandingRoute('/admin/users?page=2', '/'),
      { replace: true }
    )

    // Landing route itself opens AuthDialog in place without self-redirect looping
    vi.mocked(navigateTo).mockClear()
    dialog.closeAuthDialog()
    dialog.guardProtectedRoute(
      { path: '/', fullPath: '/', query: {} },
      { fullPath: '/' },
      '/'
    )
    expect(navigateTo).not.toHaveBeenCalled()
    expect(dialog.authDialog.value).toEqual({
      open: true,
      mode: 'login',
      redirect: '/'
    })
  })
})
