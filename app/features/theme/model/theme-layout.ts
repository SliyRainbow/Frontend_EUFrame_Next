/**
 * 主题里的布局怎么落到页面上：侧栏入口的先后与显隐、自己加的快捷入口、顶栏按钮、首页频道。
 *
 * <p>布局只认这里与站点导航认得的标识：认不得的（站点删掉了的入口、别处导入的文件）直接忽略；
 * 没写进先后的按站点默认的先后排在后面，所以站点以后加了新入口，旧主题里也会出现。</p>
 */
import type { NavigationGroup, NavigationItem } from '../../../types/layout'
import type { HomeFeeds, SidebarLayout, SidebarShortcut, TopbarLayout } from './theme-settings'

/** 顶栏上可以藏起来的快捷按钮。 */
export const TOPBAR_ACTIONS = ['check-in', 'cart', 'notifications', 'upload'] as const
export type TopbarAction = (typeof TOPBAR_ACTIONS)[number]

/** 首页信息流的频道，按站点默认的先后。 */
export const HOME_FEEDS = ['recommended', 'latest', 'following'] as const
export type HomeFeed = (typeof HOME_FEEDS)[number]

/** 快捷入口可选的图标：标识 → 图标名。认不得的用 link。 */
export const SHORTCUT_ICONS = {
  link: 'i-lucide-link',
  star: 'i-lucide-star',
  heart: 'i-lucide-heart',
  bookmark: 'i-lucide-bookmark',
  flame: 'i-lucide-flame',
  sparkles: 'i-lucide-sparkles',
  music: 'i-lucide-music',
  video: 'i-lucide-video',
  image: 'i-lucide-image',
  book: 'i-lucide-book-open',
  game: 'i-lucide-gamepad-2',
  chat: 'i-lucide-message-square',
  users: 'i-lucide-users',
  search: 'i-lucide-search'
} as const satisfies Record<string, string>
export type ShortcutIcon = keyof typeof SHORTCUT_ICONS

/** 侧栏里快捷入口那一组的 key（也是导航项 key 的前缀）。 */
export const SHORTCUT_GROUP_KEY = 'theme-shortcuts'

export function shortcutIcon(icon: string | null): string {
  // 只认自己的键：toString 之类原型上的名字不算
  return icon && Object.hasOwn(SHORTCUT_ICONS, icon) ? SHORTCUT_ICONS[icon as ShortcutIcon] : SHORTCUT_ICONS.link
}

/** 按偏好的先后排：写在 order 里的按它排在前面，其余保持原来的先后跟在后面。 */
export function orderByPreference<T extends { key: string }>(items: readonly T[], order: readonly string[]): T[] {
  const rank = new Map(order.map((key, index) => [key, index]))
  return items
    .map((item, index) => ({ item, index, rank: rank.get(item.key) ?? Number.POSITIVE_INFINITY }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(entry => entry.item)
}

/**
 * 主题里的侧栏：每组里藏掉不要的、按偏好排好先后，空了的组不显示；有快捷入口时末尾多一组。
 * 快捷入口的名字是用户自己起的，作为 label 直接显示（只当文字）。
 */
export function arrangeNavigation(groups: readonly NavigationGroup[], sidebar: SidebarLayout): NavigationGroup[] {
  const hidden = new Set(sidebar.hidden)
  const arranged = groups
    .map(group => ({ ...group, items: orderByPreference(group.items.filter(item => !hidden.has(item.key)), sidebar.order) }))
    .filter(group => group.items.length > 0)
  if (!sidebar.shortcuts.length) return arranged
  return [...arranged, {
    key: SHORTCUT_GROUP_KEY,
    labelKey: 'theme.sidebar.shortcutsGroup',
    items: sidebar.shortcuts.map(shortcutItem)
  }]
}

function shortcutItem(shortcut: SidebarShortcut, index: number): NavigationItem {
  return {
    key: `${SHORTCUT_GROUP_KEY}-${index}`,
    to: shortcut.path,
    icon: shortcutIcon(shortcut.icon),
    labelKey: '',
    label: shortcut.label
  }
}

/** 顶栏上这个按钮显不显示。 */
export function showsTopbarAction(topbar: TopbarLayout, action: TopbarAction): boolean {
  return !topbar.hidden.includes(action)
}

/** 首页看得见的频道，按偏好排好；全藏了等于没藏（首页总得有东西看）。 */
export function visibleFeeds(feeds: HomeFeeds): HomeFeed[] {
  const ordered = orderByPreference(HOME_FEEDS.map(key => ({ key })), feeds.order).map(entry => entry.key)
  const shown = ordered.filter(key => !feeds.hidden.includes(key))
  return shown.length ? shown : ordered
}

/** 进首页先看的频道：设了且看得见就用它，否则第一个看得见的。 */
export function initialFeed(feeds: HomeFeeds): HomeFeed {
  const shown = visibleFeeds(feeds)
  return shown.find(key => key === feeds.initial) ?? shown[0]!
}
