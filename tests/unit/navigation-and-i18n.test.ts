import { navigationGroups } from '../../app/config/navigation'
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

describe('layout locale resources', () => {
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
      'home.hot',
      'home.latest'
    ]

    for (const key of keys) {
      expect(getMessage(zhCN, key)).toEqual(expect.any(String))
      expect(getMessage(enUS, key)).toEqual(expect.any(String))
    }
  })
})
