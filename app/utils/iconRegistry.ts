import type { IconifyIcon, IconifyJSON } from '@iconify/types'
import { addCollection, getIcon } from '@iconify/vue'
import { ref } from 'vue'
import { extendedLucideIconNames, lucideIcons } from './lucideIcons'
import { extendedMdiIconNames, mdiIcons } from './mdiIcons'

// Core Lucide and MDI collections are bundled synchronously so SSR and public shell icons
// render without network requests. Secondary-route and backoffice icons load on demand from
// local async chunks and register via addCollection, still with zero Iconify API calls.
addCollection(lucideIcons)
addCollection(mdiIcons)

const EMPTY_ICON: IconifyIcon = { body: '', width: 24, height: 24 }
const extendedIconsVersion = ref(0)
let extendedIconsLoaded = false
let extendedIconsPromise: Promise<void> | null = null
let extendedMdiLoaded = false
let extendedMdiPromise: Promise<void> | null = null

export function ensureExtendedLucideIcons(): Promise<void> {
  if (extendedIconsLoaded) return Promise.resolve()
  extendedIconsPromise ??= import('./lucideIconsExtended')
    .then(({ lucideIconsExtended }) => {
      addCollection(lucideIconsExtended)
      extendedIconsLoaded = true
      extendedIconsVersion.value += 1
    })
    .catch((error) => {
      extendedIconsPromise = null
      throw error
    })
  return extendedIconsPromise
}

export function ensureExtendedMdiIcons(): Promise<void> {
  if (extendedMdiLoaded) return Promise.resolve()
  extendedMdiPromise ??= import('./mdiIconsExtended')
    .then(({ mdiIconsExtended }) => {
      addCollection(mdiIconsExtended)
      extendedMdiLoaded = true
      extendedIconsVersion.value += 1
    })
    .catch((error) => {
      extendedMdiPromise = null
      throw error
    })
  return extendedMdiPromise
}

const legacyMdiAliases: Record<string, string> = {
  'book-open-filled': 'book-open-page-variant',
  'file-check-filled': 'file-check',
  'gamepad-2-filled': 'gamepad-variant',
  'globe-outline': 'web',
  'globe-filled': 'earth',
  'hard-drive-outline': 'database-outline',
  'hard-drive-filled': 'database',
  'house-outline': 'home-outline',
  'house-filled': 'home',
  'image-filled': 'image',
  'layout-dashboard-filled': 'view-dashboard',
  'log-in-outline': 'login-variant',
  'log-in-filled': 'login',
  'mail-outline': 'email-outline',
  'mail-filled': 'email',
  'megaphone-filled': 'bullhorn',
  'message-square-filled': 'message-text',
  'music-note-filled': 'music-note',
  'shopping-bag-filled': 'shopping',
  'toggle-right-filled': 'toggle-switch',
  'trending-up-outline': 'chart-line-variant',
  'trending-up-filled': 'chart-line',
  'user-cog-filled': 'account-cog',
  'users-filled': 'account-group',
  'video-filled': 'video'
}

function includesIcon(collection: IconifyJSON, name: string): boolean {
  return Boolean(collection.icons[name] || collection.aliases?.[name])
}

function hasMdiIcon(name: string): boolean {
  return includesIcon(mdiIcons, name) || extendedMdiIconNames.has(name)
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

  if (prefix !== 'mdi' && (includesIcon(lucideIcons, icon) || extendedLucideIconNames.has(icon))) {
    return `lucide:${icon}`
  }
  if (prefix === 'mdi' && hasMdiIcon(icon)) return `mdi:${icon}`

  const legacyName = legacyMdiAliases[icon]
  if (legacyName && hasMdiIcon(legacyName)) return `mdi:${legacyName}`
  if (hasMdiIcon(icon)) return `mdi:${icon}`

  return 'lucide:circle-help'
}

export function resolveLocalIcon(name: string): IconifyIcon {
  // Touch reactive counter so UIcon's computed re-evaluates once extended icons finish loading.
  void extendedIconsVersion.value

  const resolved = resolveLocalIconName(name)
  const local = getIcon(resolved)
  if (local) return local

  if (resolved.startsWith('lucide:') && extendedLucideIconNames.has(resolved.slice(7))) {
    if (typeof window !== 'undefined') {
      void ensureExtendedLucideIcons().catch(() => {})
    }
    return EMPTY_ICON
  }

  if (resolved.startsWith('mdi:') && extendedMdiIconNames.has(resolved.slice(4))) {
    if (typeof window !== 'undefined') {
      void ensureExtendedMdiIcons().catch(() => {})
    }
    return EMPTY_ICON
  }

  return getIcon('lucide:circle-help') as IconifyIcon
}
