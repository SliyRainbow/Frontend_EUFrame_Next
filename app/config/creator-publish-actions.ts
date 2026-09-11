export const CREATOR_PUBLISH_ACTIONS = [
  {
    type: 'VIDEO',
    route: '/creator/new?type=VIDEO',
    icon: 'i-lucide-video',
    labelKey: 'creator.publish.VIDEO'
  },
  {
    type: 'MUSIC',
    route: '/creator/new?type=MUSIC',
    icon: 'i-lucide-music-2',
    labelKey: 'creator.publish.MUSIC'
  },
  {
    type: 'FORUM',
    route: '/creator/new?type=FORUM',
    icon: 'i-lucide-messages-square',
    labelKey: 'creator.publish.FORUM'
  }
] as const

export type CreatorPublishType = (typeof CREATOR_PUBLISH_ACTIONS)[number]['type']
export type CreatorPublishAction = (typeof CREATOR_PUBLISH_ACTIONS)[number]
