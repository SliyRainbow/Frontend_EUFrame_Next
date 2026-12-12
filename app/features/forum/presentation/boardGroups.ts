import type { ForumBoard } from '../api/forum'

export interface ForumBoardGroup {
  slug: string
  name: string
  boards: ForumBoard[]
}

/** 保留接口中的分类与版块顺序，未分类版块统一排在最后。 */
export function groupForumBoards(boards: readonly ForumBoard[]): ForumBoardGroup[] {
  const groups = new Map<string, ForumBoardGroup>()
  for (const board of boards) {
    const slug = board.categorySlug || ''
    let group = groups.get(slug)
    if (!group) {
      group = { slug, name: board.categoryName, boards: [] }
      groups.set(slug, group)
    }
    group.boards.push(board)
  }
  const ordered = [...groups.values()]
  return [...ordered.filter(group => group.slug), ...ordered.filter(group => !group.slug)]
}
