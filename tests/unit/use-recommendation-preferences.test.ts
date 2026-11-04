/**
 * 推荐设置的几个状态层：选的兴趣（及挑选时的本地选择）、兴趣画像、不想看的内容。
 *
 * 钉住：改动都是乐观的，失败只放回失败的那一项、放回原处（期间别的项可能已经成功）；
 * 成功后作废首页缓存的推荐；跳过引导失败也不打扰人；换了登录的人整份作废，在途的应答不写回来；
 * 挑兴趣从已选的开始（包括已经不在可选项里的），最多 30 个，放弃挑了一半的能回到已选。
 */
import { effectScope, nextTick, ref, type Ref } from 'vue'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useContentFeedInvalidation } from '../../app/composables/content/useContentFeed'
import { useInterests } from '../../app/composables/recommendation/useInterests'
import { useInterestProfile } from '../../app/composables/recommendation/useInterestProfile'
import { useInterestSelection } from '../../app/composables/recommendation/useInterestSelection'
import { useNotInterestedLists } from '../../app/composables/recommendation/useNotInterestedLists'
import { ApiError } from '../../app/services/http'
import {
  fetchInterests,
  removeInterest,
  saveInterests,
  skipInterestOnboarding
} from '../../app/features/recommendation/api/interests'
import { fetchInterestProfile } from '../../app/features/recommendation/api/recommendation-explanation'
import {
  fetchDismissedArticles,
  fetchMutedAuthors,
  fetchMutedTags,
  markNotInterested,
  restoreAllDismissedArticles,
  undoNotInterested
} from '../../app/features/recommendation/api/not-interested'
import type {
  DismissedArticlePage,
  InterestOverview,
  InterestProfile
} from '../../app/features/recommendation/model/recommendation'

vi.mock('../../app/composables/auth/useAuthSession', async () => {
  const { ref } = await import('vue')
  const session = { isAuthenticated: ref(true), sessionKey: ref('1:7:USER') }
  return { useAuthSession: () => session }
})
vi.mock('../../app/composables/content/useContentFeed', () => {
  const invalidate = vi.fn()
  return { useContentFeedInvalidation: () => invalidate }
})
vi.mock('../../app/features/recommendation/api/interests', () => ({
  fetchInterests: vi.fn(),
  saveInterests: vi.fn(),
  skipInterestOnboarding: vi.fn(),
  removeInterest: vi.fn()
}))
vi.mock('../../app/features/recommendation/api/recommendation-explanation', () => ({
  fetchInterestProfile: vi.fn()
}))
vi.mock('../../app/features/recommendation/api/not-interested', () => ({
  fetchDismissedArticles: vi.fn(),
  fetchMutedAuthors: vi.fn(),
  fetchMutedTags: vi.fn(),
  markNotInterested: vi.fn(),
  restoreAllDismissedArticles: vi.fn(),
  undoNotInterested: vi.fn()
}))

const session = useAuthSession() as unknown as { isAuthenticated: Ref<boolean>, sessionKey: Ref<string> }
const invalidateFeeds = vi.mocked(useContentFeedInvalidation())

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

const OVERVIEW: InterestOverview = {
  options: [{ id: '20', name: '暮光闪闪', selected: true }, { id: '30', name: '搞笑', selected: false }],
  declared: [{ id: '20', name: '暮光闪闪' }, { id: '40', name: '治愈' }],
  onboardingPending: true
}

let scope: ReturnType<typeof effectScope>

function inScope<T>(factory: () => T): T {
  scope = effectScope()
  return scope.run(factory)!
}

beforeEach(() => {
  vi.mocked(fetchInterests).mockReset().mockResolvedValue(OVERVIEW)
  vi.mocked(saveInterests).mockReset()
  vi.mocked(skipInterestOnboarding).mockReset().mockResolvedValue()
  vi.mocked(removeInterest).mockReset().mockResolvedValue()
  vi.mocked(fetchInterestProfile).mockReset()
  vi.mocked(markNotInterested).mockReset().mockResolvedValue()
  vi.mocked(undoNotInterested).mockReset().mockResolvedValue()
  vi.mocked(fetchMutedTags).mockReset().mockResolvedValue([])
  vi.mocked(fetchMutedAuthors).mockReset().mockResolvedValue([])
  vi.mocked(fetchDismissedArticles).mockReset()
  vi.mocked(restoreAllDismissedArticles).mockReset()
  invalidateFeeds.mockReset()
  session.isAuthenticated.value = true
})

afterEach(() => scope?.stop())

describe('useInterests', () => {
  it('saves the whole selection once and keeps what the server saved', async () => {
    const interests = inScope(() => useInterests())
    await interests.load()
    const saved = deferred<InterestOverview>()
    vi.mocked(saveInterests).mockReturnValueOnce(saved.promise)

    const saving = interests.save(['20', '40', '30'])

    expect(interests.saving.value).toBe(true)
    // 保存进行中不再提交第二份：两份应答要是乱序，后到的旧值会盖掉新值
    await expect(interests.save(['20'])).resolves.toBe(false)
    expect(saveInterests).toHaveBeenCalledOnce()
    saved.resolve({ ...OVERVIEW, onboardingPending: false })
    await expect(saving).resolves.toBe(true)
    expect(interests.overview.value?.onboardingPending).toBe(false)
    expect(invalidateFeeds).toHaveBeenCalledOnce()
  })

  it('keeps the previous selection when saving fails', async () => {
    const interests = inScope(() => useInterests())
    await interests.load()
    vi.mocked(saveInterests).mockRejectedValueOnce(new Error('offline'))

    await expect(interests.save(['30'])).resolves.toBe(false)

    expect(interests.overview.value).toEqual(OVERVIEW)
    expect(invalidateFeeds).not.toHaveBeenCalled()
  })

  it('removes an interest that is no longer offered and puts it back on failure', async () => {
    const interests = inScope(() => useInterests())
    await interests.load()
    vi.mocked(removeInterest).mockRejectedValueOnce(new Error('offline'))

    await expect(interests.remove('40')).resolves.toBe(false)

    expect(removeInterest).toHaveBeenCalledWith('40', expect.anything())
    expect(interests.overview.value?.declared.map(tag => tag.id)).toEqual(['20', '40'])
    expect(invalidateFeeds).not.toHaveBeenCalled()

    await expect(interests.remove('40')).resolves.toBe(true)
    expect(interests.overview.value?.declared.map(tag => tag.id)).toEqual(['20'])
    expect(invalidateFeeds).toHaveBeenCalledOnce()
  })

  it('hides the onboarding when skipped and stays quiet if the server did not take it', async () => {
    const interests = inScope(() => useInterests())
    await interests.load()
    const failure = new ApiError(500, 'boom', null, 'api.recommendation.skipInterestOnboarding')
    vi.mocked(skipInterestOnboarding).mockRejectedValueOnce(failure)

    await interests.skipOnboarding()

    expect(interests.overview.value?.onboardingPending).toBe(false)
    expect(failure.silent).toBe(true)
  })

  it('forgets the previous viewer and ignores their late answer', async () => {
    const interests = inScope(() => useInterests())
    const late = deferred<InterestOverview>()
    const next: InterestOverview = { options: [], declared: [], onboardingPending: false }
    vi.mocked(fetchInterests).mockReturnValueOnce(late.promise).mockResolvedValueOnce(next)
    const loading = interests.load()

    session.sessionKey.value = '2:8:USER'
    await nextTick()
    await vi.waitFor(() => expect(interests.overview.value).toEqual(next))
    late.resolve(OVERVIEW)
    await loading

    // 上一个人的应答迟到了也不能写回来
    expect(interests.overview.value).toEqual(next)
    session.sessionKey.value = '1:7:USER'
  })
})

describe('useInterestSelection', () => {
  it('starts from what was picked and lists the interests no longer offered as picked, after the offered ones', () => {
    const overview = ref<InterestOverview | null>(OVERVIEW)
    const selection = inScope(() => useInterestSelection(overview))

    expect(selection.selected.value).toEqual(['20', '40'])
    // 看得见的勾与数量对得上：旧兴趣 40 排在后面，显示为选中
    expect(selection.options.value.map(option => [option.id, option.selected])).toEqual([['20', true], ['30', false], ['40', true]])

    selection.toggle('30')
    selection.toggle('20')
    expect(selection.selected.value).toEqual(['40', '30'])

    // 点掉的旧兴趣留在列表里，挑的过程中还能再选回来
    selection.toggle('40')
    expect(selection.options.value.find(option => option.id === '40')?.selected).toBe(false)
  })

  it('stops adding at the limit but still lets one go, and can drop a half-made choice', () => {
    const declared = Array.from({ length: 30 }, (_, index) => ({ id: String(100 + index), name: `兴趣 ${index}` }))
    const overview = ref<InterestOverview | null>({ ...OVERVIEW, declared })
    const selection = inScope(() => useInterestSelection(overview))

    expect(selection.full.value).toBe(true)
    selection.toggle('30')
    expect(selection.selected.value).not.toContain('30')
    selection.toggle('100')
    expect(selection.full.value).toBe(false)

    selection.reset()
    expect(selection.selected.value).toHaveLength(30)
  })

  it('starts over from the new picks once the overview changes', async () => {
    const overview = ref<InterestOverview | null>(null)
    const selection = inScope(() => useInterestSelection(overview))
    expect(selection.selected.value).toEqual([])

    overview.value = OVERVIEW
    await nextTick()
    expect(selection.selected.value).toEqual(['20', '40'])
  })
})

describe('useInterestProfile', () => {
  const PROFILE: InterestProfile = {
    personalized: true,
    tags: [
      { id: '3', name: '治愈', weight: 1, declared: false, inferred: true },
      { id: '2', name: '暮光', weight: 0.5, declared: true, inferred: false },
      { id: '4', name: '冷门', weight: 0.2, declared: false, inferred: true }
    ]
  }

  it('drops a tag at once, mutes it and refreshes the home feeds', async () => {
    vi.mocked(fetchInterestProfile).mockResolvedValue(PROFILE)
    const profile = inScope(() => useInterestProfile())
    await profile.load()

    await expect(profile.removeTag({ id: '2', name: '暮光' })).resolves.toBe(true)

    expect(markNotInterested).toHaveBeenCalledWith({ kind: 'tag', id: '2', name: '暮光' }, expect.anything())
    expect(profile.profile.value?.tags.map(tag => tag.id)).toEqual(['3', '4'])
    expect(invalidateFeeds).toHaveBeenCalledOnce()
  })

  it('puts a tag back where it was when muting fails, even after another one went', async () => {
    vi.mocked(fetchInterestProfile).mockResolvedValue(PROFILE)
    const profile = inScope(() => useInterestProfile())
    await profile.load()
    const failing = deferred<void>()
    vi.mocked(markNotInterested).mockReturnValueOnce(failing.promise).mockResolvedValueOnce()

    const first = profile.removeTag({ id: '2', name: '暮光' })
    await profile.removeTag({ id: '3', name: '治愈' })
    failing.reject(new Error('offline'))

    await expect(first).resolves.toBe(false)
    // 治愈已经去掉了；暮光按权重回到冷门前面，而不是按记下的下标落到最后
    expect(profile.profile.value?.tags.map(tag => tag.id)).toEqual(['2', '4'])
  })
})

describe('useNotInterestedLists', () => {
  function articlePage(ids: string[], page = 1, totalElements = ids.length): DismissedArticlePage {
    return {
      items: ids.map(id => ({
        dismissedAt: '2026-09-25T01:00:00Z',
        content: {
          id, authorId: '7', title: `作品 ${id}`, coverUrl: null, summary: null, type: 'VIDEO',
          viewCount: 0, likeCount: 0, commentCount: 0, favoriteCount: 0,
          createdAt: null, authorNickname: '小明', authorAvatar: null, tags: []
        }
      })),
      page,
      totalPages: Math.ceil(totalElements / 20),
      totalElements
    }
  }

  it('restores one item and puts back only that one when it fails', async () => {
    vi.mocked(fetchMutedTags).mockResolvedValue([
      { id: '1', name: '甲', mutedAt: '2026-09-25T01:00:00Z' },
      { id: '2', name: '乙', mutedAt: '2026-09-24T01:00:00Z' },
      { id: '3', name: '丙', mutedAt: '2026-09-23T01:00:00Z' }
    ])
    vi.mocked(fetchDismissedArticles).mockResolvedValue(articlePage([]))
    const lists = inScope(() => useNotInterestedLists())
    await lists.loadAll()
    const failing = deferred<void>()
    vi.mocked(undoNotInterested).mockReturnValueOnce(failing.promise).mockResolvedValueOnce()

    const first = lists.restore({ kind: 'tag', id: '2', name: '乙' })
    expect(lists.isRestoring('tag', '2')).toBe(true)
    await lists.restore({ kind: 'tag', id: '1', name: '甲' })
    failing.reject(new Error('offline'))

    await expect(first).resolves.toBe(false)
    // 甲已经恢复成功，不能被整份旧列表盖回来；乙按时间回到丙前面，而不是按记下的下标落到最后
    expect(lists.tags.value?.map(tag => tag.id)).toEqual(['2', '3'])
    expect(invalidateFeeds).toHaveBeenCalledOnce()
  })

  it('restores every dismissed work only after the server confirms', async () => {
    vi.mocked(fetchDismissedArticles).mockResolvedValue(articlePage(['42', '43']))
    const lists = inScope(() => useNotInterestedLists())
    await lists.loadAll()
    const confirmed = deferred<number>()
    vi.mocked(restoreAllDismissedArticles).mockReturnValueOnce(confirmed.promise)

    const restoring = lists.restoreAllArticles()
    expect(lists.articles.value?.items).toHaveLength(2)
    confirmed.resolve(2)

    await expect(restoring).resolves.toBe(2)
    expect(lists.articles.value).toEqual({ items: [], page: 1, totalPages: 0, totalElements: 0 })
  })

  it('steps back to the last page when the one on screen no longer exists', async () => {
    vi.mocked(fetchDismissedArticles)
      .mockResolvedValueOnce({ items: [], page: 3, totalPages: 2, totalElements: 40 })
      .mockResolvedValueOnce(articlePage(['42'], 2, 40))
    const lists = inScope(() => useNotInterestedLists())

    await lists.loadArticles(3)

    expect(vi.mocked(fetchDismissedArticles).mock.calls.map(call => call[0])).toEqual([
      { page: 3, size: 20 }, { page: 2, size: 20 }
    ])
    expect(lists.articles.value?.page).toBe(2)
  })
})
