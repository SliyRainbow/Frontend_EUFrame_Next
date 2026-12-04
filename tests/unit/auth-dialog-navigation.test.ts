import { resetNuxtImportMocks, setMockRoute } from '#imports'
import { useAuthDialog } from '../../app/composables/auth/useAuthDialog'

describe('authentication dialog state', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    const dialog = useAuthDialog()
    dialog.closeAuthDialog()
    dialog.dismissedPath.value = ''
  })
  afterEach(() => useAuthDialog().closeAuthDialog())

  it('captures the current article and keeps its query and fragment when opening a dialog', () => {
    setMockRoute({ path: '/video/678', query: { episode: '2' } })
    const dialog = useAuthDialog()
    dialog.openAuthDialog('login')
    expect(dialog.authDialog.value.redirect).toBe('/video/678?episode=2')
    dialog.switchAuthMode('register')
    expect(dialog.authDialog.value.redirect).toBe('/video/678?episode=2')
    dialog.closeAuthDialog()
    expect(dialog.authDialog.value).toEqual({ open: false, mode: 'login', redirect: '' })
  })

  it.each(['https://evil.example', '//evil.example', '/%2f%2fevil.example', '/auth/login'])('rejects unsafe or recursive destinations: %s', (redirect) => {
    setMockRoute({ path: '/community', query: {} })
    const dialog = useAuthDialog()
    dialog.openAuthDialog('login', { redirect })
    expect(['/community', '/']).toContain(dialog.authDialog.value.redirect)
  })

  it('uses the explicit destination and ignores unrelated redirect parameters on content routes', () => {
    setMockRoute({ path: '/community', query: { redirect: '/account' } })
    const dialog = useAuthDialog()
    dialog.openAuthDialog('login', { redirect: '/creator/new?type=FORUM' })
    expect(dialog.authDialog.value.redirect).toBe('/creator/new?type=FORUM')
    dialog.openAuthDialog()
    expect(dialog.authDialog.value.redirect).toBe('/community?redirect=%2Faccount')
  })

  it('keeps a required destination until the visitor dismisses the dialog', () => {
    setMockRoute({ path: '/merchant/orders', query: {} })
    const dialog = useAuthDialog()

    dialog.requireAuth('/merchant/orders')
    expect(dialog.authDialog.value).toMatchObject({ open: true, mode: 'login', redirect: '/merchant/orders' })

    dialog.dismissAuthDialog()
    expect(dialog.authDialog.value.open).toBe(false)
    expect(dialog.dismissedPath.value).toBe('/merchant/orders')

    dialog.openAuthDialog('register')
    expect(dialog.dismissedPath.value).toBe('')
  })
})
