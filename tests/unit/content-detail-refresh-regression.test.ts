import { effectScope, nextTick, ref } from 'vue'
import { useGalleryDetail } from '../../app/composables/content/useGalleryDetail'
import { createEmptyGalleryDetail } from '../../app/features/content/model/gallery-detail'
import { useContentDetail } from '../../app/composables/content/useContentDetail'

describe('content detail section lifecycle', () => {
  it('retains comments after the same article body is refreshed and clears them on account changes', async () => {
    const scope = effectScope()
    const viewer = ref('account:1')
    const initial = ref({ ...createEmptyGalleryDetail('1'), title: 'Work' })
    const state = scope.run(() => useGalleryDetail(ref('1'), {
      initialDetail: initial, viewerKey: viewer,
      commentsFetcher: async () => ({ items: [], nextCursor: null, hasMore: false }),
      recommendationsFetcher: async () => []
    }))!
    state.detail.value.comments.push({ id: '2', userId: '1', author: 'Reader', avatarUrl: '', content: 'New comment',
      postedAt: '', likes: 0, isLiked: false })
    initial.value = { ...initial.value, bodyHtml: '<p>Unlocked body</p>' }
    await nextTick()
    expect(state.detail.value.comments.map(comment => comment.id)).toEqual(['2'])
    expect(state.detail.value.bodyHtml).toContain('Unlocked body')
    viewer.value = 'guest'
    expect(state.detail.value.comments).toEqual([])
    expect(state.detail.value.bodyHtml).not.toContain('Unlocked body')
    scope.stop()
  })

  it('retries only the failed section and does not duplicate a pending retry', async () => {
    const scope = effectScope()
    const failure = new Error('Temporary comment failure')
    const comments = vi.fn().mockRejectedValueOnce(failure).mockResolvedValue(['comment'])
    const recommendations = vi.fn(async () => ['suggestion'])
    const state = scope.run(() => useContentDetail('1', {
      initialDetail: { id: '1', comments: [] as string[], recommendations: [] as string[] },
      createEmpty: id => ({ id, comments: [] as string[], recommendations: [] as string[] }),
      fetcher: async () => ({ id: '1', comments: [] as string[], recommendations: [] as string[] }),
      deferredSections: {
        comments: { fetcher: comments, apply: (detail, value) => ({ ...detail, comments: value as string[] }) },
        recommendations: { fetcher: recommendations, apply: (detail, value) => ({ ...detail, recommendations: value as string[] }) }
      }
    }))!
    await state.loadDeferred()
    expect(state.deferredErrors.comments!.value).toBe(failure)
    expect(state.detail.value.recommendations).toEqual(['suggestion'])
    await Promise.all([state.retrySection('comments'), state.retrySection('comments')])
    expect(comments).toHaveBeenCalledTimes(2)
    expect(recommendations).toHaveBeenCalledTimes(1)
    expect(state.detail.value.comments).toEqual(['comment'])
    expect(state.deferredErrors.comments!.value).toBeNull()
    scope.stop()
  })
})
