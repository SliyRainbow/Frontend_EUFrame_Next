import { fetchForumHighlights, fetchForumHighlightSlots, saveForumHighlightSlots } from '../../app/features/forum/api/forum-highlights'
import type { Fetcher } from '../../app/services/http'

it('preserves topic ids and rejects unsafe image URLs in public and management views', async () => {
  const topicId = '9007199254740993'
  const fetcher = vi.fn().mockResolvedValue({ code: 200, data: [{ topicId, title: '精选', coverImage: 'javascript:alert(1)' }] })
  expect((await fetchForumHighlights({ fetcher: fetcher as Fetcher }))[0]).toMatchObject({ topicId, coverImage: '' })
  expect((await fetchForumHighlightSlots({ fetcher: fetcher as Fetcher }))[0]).toMatchObject({ topicId, coverImage: '' })
  const slots = [{ position: 1, topicId, recommendation: '推荐', enabled: true, startsAt: null, endsAt: null, version: 4 }]
  await saveForumHighlightSlots(slots, { fetcher: fetcher as Fetcher })
  expect(fetcher).toHaveBeenLastCalledWith('/api/admin/forum/highlights', expect.objectContaining({ method: 'PUT', body: { slots } }))
})
