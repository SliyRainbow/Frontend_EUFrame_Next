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
      {
        key: 'discussions',
        to: '/community',
        icon: 'i-lucide-message-square',
        labelKey: 'nav.items.discussions',
        // 版块与 V13 种子数据一一对应（slug 稳定）；activeQuery 保证 ?board= 精确高亮
        children: [
          { key: 'forum-all', to: '/community', absentQuery: ['board'], labelKey: 'forum.boards.all' },
          { key: 'forum-directory', to: '/community/boards', labelKey: 'forum.boards.directory' },
          { key: 'forum-newcomer', to: '/community?board=newcomer', activeQuery: { board: 'newcomer' }, labelKey: 'forum.boards.newcomer' },
          { key: 'forum-general-chat', to: '/community?board=general-chat', activeQuery: { board: 'general-chat' }, labelKey: 'forum.boards.generalChat' },
          { key: 'forum-water', to: '/community?board=water', activeQuery: { board: 'water' }, labelKey: 'forum.boards.water' },
          { key: 'forum-canon-talk', to: '/community?board=canon-talk', activeQuery: { board: 'canon-talk' }, labelKey: 'forum.boards.canonTalk' },
          { key: 'forum-pony-tips', to: '/community?board=pony-tips', activeQuery: { board: 'pony-tips' }, labelKey: 'forum.boards.ponyTips' },
          { key: 'forum-experience', to: '/community?board=experience', activeQuery: { board: 'experience' }, labelKey: 'forum.boards.experience' },
          { key: 'forum-bug-report', to: '/community?board=bug-report', activeQuery: { board: 'bug-report' }, labelKey: 'forum.boards.bugReport' },
          { key: 'forum-feature-request', to: '/community?board=feature-request', activeQuery: { board: 'feature-request' }, labelKey: 'forum.boards.featureRequest' },
          { key: 'forum-site-affairs', to: '/community?board=site-affairs', activeQuery: { board: 'site-affairs' }, labelKey: 'forum.boards.siteAffairs' }
        ]
      },
      { key: 'market', to: '/market', icon: 'i-lucide-shopping-bag', labelKey: 'nav.items.market' }
      // 平台自营的装扮不放侧栏：买与穿戴都在用户中心的「个性装扮」里
    ]
  }
]
