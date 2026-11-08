import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import { useAuthDialog } from '../../app/composables/auth/useAuthDialog'
import { useAuthNavigation } from '../../app/composables/auth/useAuthNavigation'

describe('authentication navigation', () => {
  beforeEach(() => { resetNuxtImportMocks(); useAuthDialog().closeAuthDialog() })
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

  it('uses the explicit creator destination and ignores unrelated redirect parameters on content routes', () => {
    setMockRoute({ path: '/community', query: { redirect: '/account' } })
    const navigation = useAuthNavigation()
    navigation.goToAuthPage('login', { redirect: '/creator/new?type=FORUM' })
    expect(useAuthDialog().authDialog.value.redirect).toBe('/creator/new?type=FORUM')
    navigation.goToAuthPage()
    expect(useAuthDialog().authDialog.value.redirect).toBe('/community?redirect=%2Faccount')
  })

  it('keeps direct auth links as pages and resumes their validated destination', () => {
    setMockRoute({ path: '/auth/login', query: { redirect: '/creator/media' } })
    const navigation = useAuthNavigation()
    navigation.goToAuthPage('register')
    expect(useRouter().push).toHaveBeenCalledWith({ path: '/auth/register', query: { redirect: '/creator/media' } })
    navigation.goBackAfterAuth()
    expect(useRouter().replace).toHaveBeenCalledWith('/creator/media')
    expect(useAuthDialog().authDialog.value.open).toBe(false)
  })
})
