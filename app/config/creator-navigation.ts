import type { NavigationGroup } from '../types/layout'
import { CREATOR_PUBLISH_ACTIONS } from './creator-publish-actions'

export const creatorNavigationGroups: NavigationGroup[] = [
  {
    key: 'creator-workspace',
    labelKey: 'creator.nav.groups.workspace',
    items: [
      { key: 'creator-home', to: '/creator', icon: 'i-lucide-layout-dashboard', labelKey: 'creator.nav.items.home' },
      { key: 'creator-content', to: '/creator/content', icon: 'i-lucide-files', labelKey: 'creator.nav.items.content' },
      { key: 'creator-topics', to: '/creator/topics', icon: 'i-lucide-message-square-text', labelKey: 'creator.nav.items.topics' },
      { key: 'creator-media', to: '/creator/media', icon: 'i-lucide-folder-open', labelKey: 'creator.nav.items.media' },
      { key: 'creator-data', to: '/creator/data', icon: 'i-lucide-chart-no-axes-column-increasing', labelKey: 'creator.nav.items.data' },
      {
        key: 'creator-new',
        to: '/creator/new',
        icon: 'i-lucide-square-pen',
        labelKey: 'creator.nav.items.new',
        children: CREATOR_PUBLISH_ACTIONS.map(action => ({
          key: `creator-new-${action.type.toLowerCase()}`,
          to: action.route,
          labelKey: action.labelKey,
          activeQuery: { type: action.type }
        }))
      }
    ]
  },
  {
    key: 'creator-site',
    labelKey: 'creator.nav.groups.site',
    items: [
      { key: 'creator-return', to: '/', icon: 'i-lucide-arrow-left', labelKey: 'creator.nav.items.returnHome' }
    ]
  }
]
