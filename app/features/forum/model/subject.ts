export interface ForumSubject {
  id: string
  name: string
  postCount: number
  pinned?: boolean
}

export const FORUM_SUBJECT_MAX_LENGTH = 24

export function forumSubjectRoute(id: string): string {
  return `/community?subject=${encodeURIComponent(id)}`
}
