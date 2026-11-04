/**
 * 主题里的布局怎么落到页面上：侧栏按偏好排先后、藏入口、空组不显示、快捷入口另起一组且名字原样显示；
 * 没写进先后的入口（站点新加的）排在后面照样出现；顶栏按钮可藏；首页频道全藏等于没藏，先看哪个跟着显隐走。
 */
import {
  arrangeNavigation,
  initialFeed,
  orderByPreference,
  SHORTCUT_GROUP_KEY,
  shortcutIcon,
  showsTopbarAction,
  visibleFeeds
} from '../../app/features/theme/model/theme-layout'
import type { NavigationGroup } from '../../app/types/layout'

const GROUPS: NavigationGroup[] = [
  {
    key: 'explore',
    labelKey: 'nav.groups.explore',
    items: [
      { key: 'home', to: '/', icon: 'i-lucide-house', labelKey: 'nav.items.home' },
      { key: 'video', to: '/video', icon: 'i-lucide-video', labelKey: 'nav.items.video' },
      { key: 'music', to: '/music', icon: 'i-lucide-music', labelKey: 'nav.items.music' }
    ]
  },
  {
    key: 'community',
    labelKey: 'nav.groups.community',
    items: [{ key: 'market', to: '/market', icon: 'i-lucide-shopping-bag', labelKey: 'nav.items.market' }]
  }
]

describe('theme layout', () => {
  it('orders by preference and keeps the rest in their own order after it', () => {
    const items = [{ key: 'a' }, { key: 'b' }, { key: 'c' }, { key: 'd' }]
    expect(orderByPreference(items, ['c', 'a', 'gone']).map(item => item.key)).toEqual(['c', 'a', 'b', 'd'])
  })

  it('arranges the sidebar, drops emptied groups and adds the shortcuts as their own group', () => {
    const groups = arrangeNavigation(GROUPS, {
      order: ['music', 'home'],
      hidden: ['market'],
      collapsed: false,
      shortcuts: [{ label: '水区', path: '/community?board=water', icon: 'star' }, { label: '首页', path: '/', icon: 'unknown' }]
    })

    expect(groups.map(group => group.key)).toEqual(['explore', SHORTCUT_GROUP_KEY])
    expect(groups[0]!.items.map(item => item.key)).toEqual(['music', 'home', 'video'])
    expect(groups[1]!.items).toEqual([
      { key: `${SHORTCUT_GROUP_KEY}-0`, to: '/community?board=water', icon: 'i-lucide-star', labelKey: '', label: '水区' },
      { key: `${SHORTCUT_GROUP_KEY}-1`, to: '/', icon: 'i-lucide-link', labelKey: '', label: '首页' }
    ])
    // 没有偏好时原样
    expect(arrangeNavigation(GROUPS, { order: [], hidden: [], collapsed: false, shortcuts: [] })).toEqual(GROUPS)
  })

  it('falls back to the link icon for an icon it does not know', () => {
    expect(shortcutIcon(null)).toBe('i-lucide-link')
    expect(shortcutIcon('toString')).toBe('i-lucide-link')
    expect(shortcutIcon('heart')).toBe('i-lucide-heart')
  })

  it('hides only the top bar buttons the theme names', () => {
    expect(showsTopbarAction({ hidden: ['cart'] }, 'cart')).toBe(false)
    expect(showsTopbarAction({ hidden: ['cart'] }, 'upload')).toBe(true)
  })

  it('keeps at least one feed and opens the chosen one only while it is shown', () => {
    expect(visibleFeeds({ order: ['latest'], hidden: ['following'], initial: null })).toEqual(['latest', 'recommended'])
    expect(visibleFeeds({ order: [], hidden: ['recommended', 'latest', 'following'], initial: null }))
      .toEqual(['recommended', 'latest', 'following'])
    expect(initialFeed({ order: [], hidden: [], initial: 'following' })).toBe('following')
    expect(initialFeed({ order: ['latest'], hidden: ['following'], initial: 'following' })).toBe('latest')
    expect(initialFeed({ order: [], hidden: [], initial: 'unknown' })).toBe('recommended')
  })
})
