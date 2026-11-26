import { defaultPublicSettings } from '../../app/composables/system/useSiteSettings'
import {
  evaluateRoutePolicy,
  isCreatorPublishTypeEnabled,
  resolveRouteModuleKey,
  resolveSafeMaintenanceReturnPath,
  shouldRenderMaintenanceView
} from '../../app/features/system/model/site-policy'
import type { PublicSiteSettings } from '../../app/types/system'

function buildSettings(mutate?: (draft: PublicSiteSettings) => void): PublicSiteSettings {
  const settings = defaultPublicSettings()
  mutate?.(settings)
  return settings
}

describe('site-policy domain rules', () => {
  it('maps public module routes accurately without matching admin or account paths', () => {
    expect(resolveRouteModuleKey('/video')).toBe('video')
    expect(resolveRouteModuleKey('/video/42')).toBe('video')
    expect(resolveRouteModuleKey('/community/topic/9')).toBe('community')
    expect(resolveRouteModuleKey('/market/orders')).toBe('market')
    expect(resolveRouteModuleKey('/search')).toBe('search')
    expect(resolveRouteModuleKey('/admin/content')).toBeNull()
    expect(resolveRouteModuleKey('/account/profile')).toBeNull()
  })

  it('redirects guests and non-admins to /maintenance while exempting /auth and administrators', () => {
    const settings = buildSettings((draft) => {
      draft.announcement.maintenanceMode = true
      draft.announcement.maintenanceNotice = '数据库例行维护'
    })

    expect(shouldRenderMaintenanceView({ path: '/', settings, isAdministrator: false })).toBe(true)
    expect(shouldRenderMaintenanceView({ path: '/video/1', settings, isAdministrator: false })).toBe(true)
    expect(shouldRenderMaintenanceView({ path: '/auth/login', settings, isAdministrator: false })).toBe(false)
    expect(shouldRenderMaintenanceView({ path: '/admin/system', settings, isAdministrator: false })).toBe(false)
    expect(shouldRenderMaintenanceView({ path: '/', settings, isAdministrator: true })).toBe(false)

    expect(evaluateRoutePolicy({
      path: '/',
      fullPath: '/',
      settings,
      isAuthenticated: false,
      isAdministrator: false
    })).toEqual({
      action: 'redirect',
      to: '/maintenance'
    })

    expect(evaluateRoutePolicy({
      path: '/video/1',
      fullPath: '/video/1?tab=comments',
      settings,
      isAuthenticated: true,
      isAdministrator: false
    })).toEqual({
      action: 'redirect',
      to: { path: '/maintenance', query: { redirect: '/video/1?tab=comments' } }
    })

    expect(evaluateRoutePolicy({
      path: '/maintenance',
      fullPath: '/maintenance?redirect=%2Fvideo%2F1',
      redirectQuery: '/video/1',
      settings,
      isAuthenticated: false,
      isAdministrator: false
    })).toEqual({ action: 'allow' })

    expect(evaluateRoutePolicy({
      path: '/maintenance',
      fullPath: '/maintenance?redirect=%2Fvideo%2F1',
      redirectQuery: '/video/1',
      settings,
      isAuthenticated: true,
      isAdministrator: true
    })).toEqual({ action: 'redirect', to: '/video/1' })

    expect(evaluateRoutePolicy({
      path: '/admin/system',
      fullPath: '/admin/system?tab=1',
      settings,
      isAuthenticated: false,
      isAdministrator: false
    })).toEqual({
      action: 'redirect',
      to: { path: '/auth/login', query: { redirect: '/admin/system?tab=1' } }
    })
  })

  it('returns visitors from /maintenance safely when maintenance mode is off and blocks open redirects', () => {
    const settings = buildSettings()

    expect(evaluateRoutePolicy({
      path: '/maintenance',
      fullPath: '/maintenance?redirect=%2Fvideo%2F12',
      redirectQuery: '/video/12',
      settings,
      isAuthenticated: false,
      isAdministrator: false
    })).toEqual({ action: 'redirect', to: '/video/12' })

    expect(resolveSafeMaintenanceReturnPath('/community/topic/9?page=2')).toBe('/community/topic/9?page=2')
    expect(resolveSafeMaintenanceReturnPath('https://evil.example/phish')).toBe('/')
    expect(resolveSafeMaintenanceReturnPath('//evil.example/phish')).toBe('/')
    expect(resolveSafeMaintenanceReturnPath('/maintenance?redirect=/')).toBe('/')
  })

  it('redirects unauthenticated visitors to login when allowGuestBrowse is false except /auth and /docs', () => {
    const settings = buildSettings((draft) => {
      draft.registration.allowGuestBrowse = false
    })

    expect(evaluateRoutePolicy({
      path: '/video/12',
      fullPath: '/video/12',
      settings,
      isAuthenticated: false,
      isAdministrator: false
    })).toEqual({
      action: 'redirect',
      to: { path: '/auth/login', query: { redirect: '/video/12' } }
    })

    expect(evaluateRoutePolicy({
      path: '/docs/terms',
      fullPath: '/docs/terms',
      settings,
      isAuthenticated: false,
      isAdministrator: false
    })).toEqual({ action: 'allow' })

    expect(evaluateRoutePolicy({
      path: '/video/12',
      fullPath: '/video/12',
      settings,
      isAuthenticated: true,
      isAdministrator: false
    })).toEqual({ action: 'allow' })
  })

  it('redirects disabled public modules back to home while keeping admin accessible', () => {
    const settings = buildSettings((draft) => {
      draft.modules.music = false
      draft.modules.community = false
    })

    expect(evaluateRoutePolicy({
      path: '/music/8',
      fullPath: '/music/8',
      settings,
      isAuthenticated: true,
      isAdministrator: true
    })).toEqual({ action: 'redirect', to: '/' })

    expect(evaluateRoutePolicy({
      path: '/admin/content',
      fullPath: '/admin/content',
      settings,
      isAuthenticated: true,
      isAdministrator: true
    })).toEqual({ action: 'allow' })

    expect(isCreatorPublishTypeEnabled('MUSIC', settings.modules)).toBe(false)
    expect(isCreatorPublishTypeEnabled('FORUM', settings.modules)).toBe(false)
    expect(isCreatorPublishTypeEnabled('VIDEO', settings.modules)).toBe(true)
  })

  it('redirects guests from /community to login when community.allowGuestView is false', () => {
    const settings = buildSettings((draft) => {
      draft.community.allowGuestView = false
    })

    expect(evaluateRoutePolicy({
      path: '/community',
      fullPath: '/community?category=2',
      settings,
      isAuthenticated: false,
      isAdministrator: false
    })).toEqual({
      action: 'redirect',
      to: { path: '/auth/login', query: { redirect: '/community?category=2' } }
    })

    expect(evaluateRoutePolicy({
      path: '/community',
      fullPath: '/community?category=2',
      settings,
      isAuthenticated: true,
      isAdministrator: false
    })).toEqual({ action: 'allow' })
  })
})
