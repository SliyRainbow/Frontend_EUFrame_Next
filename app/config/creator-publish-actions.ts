import { CONTENT_DRAFT_TYPES } from '../features/content/model/content-draft'
import { CONTENT_TYPE_ICONS } from '../features/content/presentation/content-type-icons'

/** 创作中心「新建作品」下的入口：已开放投稿的品类（与类型选择页同一来源）加论坛帖。 */
export const CREATOR_PUBLISH_ACTIONS = [
  ...CONTENT_DRAFT_TYPES.map(type => ({
    type,
    route: `/creator/new?type=${type}`,
    icon: CONTENT_TYPE_ICONS[type],
    labelKey: `creator.publish.${type}`
  })),
  {
    type: 'FORUM',
    route: '/creator/new?type=FORUM',
    icon: 'i-lucide-messages-square',
    labelKey: 'creator.publish.FORUM'
  }
] as const
