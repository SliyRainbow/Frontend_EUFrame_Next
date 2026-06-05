import type { NavigationGroup } from '../types/layout'

export const navigationGroups: NavigationGroup[] = [
  {
    key: 'explore',
    labelKey: 'nav.groups.explore',
    items: [
      { key: 'home', to: '/', icon: 'i-lucide-house', labelKey: 'nav.items.home' },
      { key: 'video', to: '/video', icon: 'i-lucide-video', labelKey: 'nav.items.video' },
      { key: 'music', to: '/music', icon: 'i-lucide-music', labelKey: 'nav.items.music' },
      { key: 'gallery', to: '/gallery', icon: 'i-lucide-image', labelKey: 'nav.items.gallery' },
      { key: 'literature', to: '/literature', icon: 'i-lucide-book-open', labelKey: 'nav.items.literature' },
      { key: 'games', to: '/games', icon: 'i-lucide-gamepad-2', labelKey: 'nav.items.games' }
    ]
  },
  {
    key: 'community',
    labelKey: 'nav.groups.community',
    items: [
      { key: 'discussions', to: '/community', icon: 'i-lucide-message-square', labelKey: 'nav.items.discussions' },
      { key: 'market', to: '/market', icon: 'i-lucide-shopping-bag', labelKey: 'nav.items.market' }
    ]
  }
]
