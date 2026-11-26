import { navigationGroups } from '../../app/config/navigation'
import { creatorNavigationGroups } from '../../app/config/creator-navigation'
import { CREATOR_PUBLISH_ACTIONS } from '../../app/config/creator-publish-actions'
import zhCN from '../../app/i18n/locales/zh-CN'
import enUS from '../../app/i18n/locales/en-US'

const emojiPattern = /\p{Extended_Pictographic}/u

function getMessage(source: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((current, segment) => {
    if (!current || typeof current !== 'object') {
      return undefined
    }

    return (current as Record<string, unknown>)[segment]
  }, source)
}

describe('navigationGroups', () => {
  it('defines the confirmed sidebar groups and entries', () => {
    expect(navigationGroups).toHaveLength(2)
    expect(navigationGroups[0]?.key).toBe('explore')
    expect(navigationGroups[0]?.items.map((item) => item.key)).toEqual([
      'home',
      'video',
      'music',
      'gallery',
      'literature',
      'games'
    ])
    expect(navigationGroups[1]?.key).toBe('community')
    // 装扮商城在用户中心里，不进侧栏
    expect(navigationGroups[1]?.items.map((item) => item.key)).toEqual([
      'discussions',
      'market'
    ])
  })

  it('uses normalized icon names instead of emoji icons', () => {
    const icons = navigationGroups.flatMap((group) => group.items.map((item) => item.icon))

    expect(icons.length).toBeGreaterThan(0)
    expect(icons.every((icon) => icon.startsWith('i-lucide-'))).toBe(true)
    expect(icons.every((icon) => !emojiPattern.test(icon))).toBe(true)
  })

  it('keeps forum boards inside the community instead of duplicating them in global navigation', () => {
    const forum = navigationGroups.flatMap(group => group.items).find(item => item.key === 'discussions')!
    expect(forum.to).toBe('/community')
    expect(forum.children).toBeUndefined()
  })

  it('uses i18n keys for all labels', () => {
    const labelKeys = navigationGroups.flatMap((group) => [
      group.labelKey,
      ...group.items.map((item) => item.labelKey)
    ])

    for (const key of labelKeys) {
      expect(getMessage(zhCN, key)).toEqual(expect.any(String))
      expect(getMessage(enUS, key)).toEqual(expect.any(String))
    }
  })
})

describe('creatorNavigationGroups', () => {
  it('defines the creator workspace without duplicating the user-menu site return entry', () => {
    expect(creatorNavigationGroups.map(group => group.key)).toEqual(['creator-workspace'])
    expect(creatorNavigationGroups[0]?.items.map(item => item.to)).toEqual([
      '/creator', '/creator/content', '/creator/topics', '/creator/media', '/creator/data', '/creator/new'
    ])
    expect(creatorNavigationGroups.flatMap(group => group.items.map(item => item.to))).not.toContain('/')
  })

  it('uses the explicit creator-home label in both locales', () => {
    expect(getMessage(zhCN, 'creator.nav.items.home')).toBe('创作首页')
    expect(getMessage(enUS, 'creator.nav.items.home')).toBe('Creator home')
  })

  it('derives VIDEO and MUSIC child destinations from the publish actions', () => {
    const newItem = creatorNavigationGroups[0]?.items.find(item => item.key === 'creator-new')
    expect(newItem?.children).toEqual(CREATOR_PUBLISH_ACTIONS.map(action => ({
      key: `creator-new-${action.type.toLowerCase()}`,
      to: action.route,
      labelKey: action.labelKey,
      activeQuery: { type: action.type }
    })))
  })

  it('uses mirrored translations for every creator navigation label', () => {
    const keys = creatorNavigationGroups.flatMap(group => [group.labelKey, ...group.items.map(item => item.labelKey)])
    for (const key of keys) {
      expect(getMessage(zhCN, key)).toEqual(expect.any(String))
      expect(getMessage(enUS, key)).toEqual(expect.any(String))
    }
  })
})

describe('layout locale contents', () => {
  it('contains required layout messages in zh-CN and en-US', () => {
    const keys = [
      'app.name',
      'app.tagline',
      'common.menu',
      'topbar.searchPlaceholder',
      'topbar.checkIn',
      'topbar.upload',
      'topbar.notifications',
      'userMenu.language',
      'userMenu.theme',
      'userMenu.profile',
      'userMenu.logout',
      'checkIn.dailyTitle',
      'checkIn.monthFormat',
      'checkIn.streakDays',
      'checkIn.signInButton',
      'checkIn.signInButtonGuest',
      'footer.copyright',
      'footer.terms',
      'footer.privacy',
      'footer.contact',
      'home.heroTitle',
      'home.heroSubtitle',
      'home.recommended',
      'home.latest'
    ]

    for (const key of keys) {
      expect(getMessage(zhCN, key)).toEqual(expect.any(String))
      expect(getMessage(enUS, key)).toEqual(expect.any(String))
    }
  })
})
