import type { IconifyIcon, IconifyJSON } from '@iconify/types'
import { icons as lucideIcons } from '@iconify-json/lucide'
import { addCollection, getIcon } from '@iconify/vue'
import { defineNuxtPlugin } from '#imports'
import { mdiIcons } from '../utils/mdi-icons'

// Both collections are bundled with the application. UIcon resolves icon data from
// this registry directly, so rendering never falls through to the Iconify API.
addCollection(lucideIcons)
addCollection(mdiIcons)

const legacyMdiAliases: Record<string, string> = {
  'alert-circle': 'alert-circle-outline',
  'alert-triangle': 'alert-outline',
  'align-vertical-justify-end': 'format-vertical-align-bottom',
  'align-vertical-justify-start': 'format-vertical-align-top',
  'arrow-right-left': 'swap-horizontal',
  baseline: 'format-text',
  'book-open': 'book-open-page-variant-outline',
  'book-open-filled': 'book-open-page-variant',
  'calendar-check': 'calendar-check-outline',
  'check-check': 'check-all',
  'check-circle-2': 'check-circle-outline',
  'circle-alert': 'alert-circle-outline',
  'clock-3': 'clock-outline',
  'cloud-off': 'cloud-off-outline',
  'file-check': 'file-check-outline',
  'file-check-filled': 'file-check',
  'file-text': 'file-document-outline',
  'external-link': 'open-in-new',
  flame: 'fire',
  'gamepad-2': 'gamepad-variant-outline',
  'gamepad-2-filled': 'gamepad-variant',
  'globe-outline': 'web',
  'globe-filled': 'earth',
  'hard-drive': 'harddisk',
  'hard-drive-outline': 'database-outline',
  'hard-drive-filled': 'database',
  hash: 'pound',
  house: 'home-outline',
  'house-outline': 'home-outline',
  'house-filled': 'home',
  'image-off': 'image-off-outline',
  'image-up': 'image-plus-outline',
  'image-filled': 'image',
  'key-round': 'key-outline',
  'layout-dashboard': 'view-dashboard-outline',
  'layout-dashboard-filled': 'view-dashboard',
  'layout-grid': 'view-grid-outline',
  list: 'format-list-bulleted',
  'list-music': 'playlist-music-outline',
  'loader-2': 'loading',
  'loader-circle': 'loading',
  'lock-keyhole': 'lock-outline',
  'log-in': 'login',
  'log-in-outline': 'login-variant',
  'log-in-filled': 'login',
  'log-out': 'logout',
  'mail-outline': 'email-outline',
  'mail-filled': 'email',
  'map-pin': 'map-marker-outline',
  megaphone: 'bullhorn-outline',
  'megaphone-filled': 'bullhorn',
  'message-circle': 'message-outline',
  'message-square': 'message-text-outline',
  'message-square-text': 'message-text-outline',
  'message-square-filled': 'message-text',
  'more-horizontal': 'dots-horizontal',
  'music-2': 'music-note',
  'music-note-filled': 'music-note',
  'package-open': 'package-variant',
  'pen-line': 'pencil-outline',
  'pen-square': 'square-edit-outline',
  'refresh-cw': 'refresh',
  'repeat-1': 'repeat-once',
  'share-2': 'share-variant-outline',
  'shield-check': 'shield-check-outline',
  'shopping-bag': 'shopping-outline',
  'shopping-bag-filled': 'shopping',
  'skip-back': 'skip-previous',
  'skip-forward': 'skip-next',
  'thumbs-up': 'thumb-up-outline',
  'toggle-right': 'toggle-switch-outline',
  'toggle-right-filled': 'toggle-switch',
  'trending-up': 'trending-up',
  'trending-up-outline': 'chart-line-variant',
  'trending-up-filled': 'chart-line',
  'user-check': 'account-check-outline',
  'user-cog': 'account-cog-outline',
  'user-cog-filled': 'account-cog',
  'user-plus': 'account-plus-outline',
  'user-round': 'account-circle-outline',
  user: 'account-outline',
  users: 'account-group-outline',
  'users-filled': 'account-group',
  'video-filled': 'video',
  'volume-2': 'volume-high',
  'volume-x': 'volume-off',
  coins: 'cash-multiple',
  globe: 'web',
  info: 'information-outline',
  moon: 'weather-night',
  search: 'magnify',
  settings: 'cog-outline',
  smartphone: 'cellphone',
  sun: 'white-balance-sunny',
  x: 'close',
  zap: 'lightning-bolt-outline',
  'zoom-in': 'magnify-plus-outline'
}

function includesIcon(collection: IconifyJSON, name: string): boolean {
  return Boolean(collection.icons[name] || collection.aliases?.[name])
}

function parseIconName(name: string): { prefix?: 'lucide' | 'mdi'; icon: string } {
  const value = name.trim()
  const colonName = /^(lucide|mdi):(.+)$/.exec(value)
  if (colonName) return { prefix: colonName[1] as 'lucide' | 'mdi', icon: colonName[2]! }

  const className = /^i-(lucide|mdi)-(.+)$/.exec(value)
  if (className) return { prefix: className[1] as 'lucide' | 'mdi', icon: className[2]! }

  return { icon: value.replace(/^i-/, '') }
}

export function resolveLocalIconName(name: string): string {
  const { prefix, icon } = parseIconName(name)

  if (prefix !== 'mdi' && includesIcon(lucideIcons, icon)) return `lucide:${icon}`
  if (prefix === 'mdi' && includesIcon(mdiIcons, icon)) return `mdi:${icon}`

  const legacyName = legacyMdiAliases[icon]
  if (legacyName && includesIcon(mdiIcons, legacyName)) return `mdi:${legacyName}`
  if (includesIcon(mdiIcons, icon)) return `mdi:${icon}`

  return 'lucide:circle-help'
}

export function resolveLocalIcon(name: string): IconifyIcon {
  return getIcon(resolveLocalIconName(name)) ?? getIcon('lucide:circle-help') as IconifyIcon
}

export default defineNuxtPlugin(() => {})
