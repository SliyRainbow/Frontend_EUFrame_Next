import { fetchForumSubject, fetchForumSubjects } from '../../app/features/forum/api/forum-subjects'
import { fetchForumTopics } from '../../app/features/forum/api/forum'
import type { Fetcher } from '../../app/services/http'

it('uses a string subject id and passes it through listing, sort and cursor queries', async () => {
  const id = '9007199254740993'
  const subject = { id, name: '月下闲话', postCount: 3 }
  const fetcher = vi.fn().mockResolvedValueOnce({ code: 200, data: [subject] }).mockResolvedValueOnce({ code: 200, data: subject })
    .mockResolvedValueOnce({ code: 200, data: { pinned: [], items: [], hasMore: false, nextCursor: null } })
  expect(await fetchForumSubjects('月下', { fetcher: fetcher as Fetcher })).toEqual([subject])
  expect(await fetchForumSubject(id, { fetcher: fetcher as Fetcher })).toEqual(subject)
  await fetchForumTopics({ subject: id, board: 'water', sort: 'hot', cursor: '4_50' }, { fetcher: fetcher as Fetcher })
  expect(fetcher).toHaveBeenLastCalledWith('/api/forum/topics', expect.objectContaining({ query: expect.objectContaining({ subject: id, board: 'water', sort: 'hot', cursor: '4_50' }) }))
})
