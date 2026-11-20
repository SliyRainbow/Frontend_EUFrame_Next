export interface ForumHighlight {
  topicId: string
  title: string
  coverImage: string
  boardName: string
  recommendation: string
}

export interface ForumHighlightSlot {
  position: number
  topicId: string | null
  title: string | null
  coverImage: string | null
  available: boolean
  recommendation: string
  enabled: boolean
  startsAt: string | null
  endsAt: string | null
  version: number
}

export type ForumHighlightWrite = Pick<ForumHighlightSlot, 'position' | 'topicId' | 'recommendation' | 'enabled' | 'startsAt' | 'endsAt' | 'version'>
