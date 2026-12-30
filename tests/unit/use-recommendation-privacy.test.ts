/**
 * 推荐隐私开关的状态层：乐观地拨、失败拨回、同一时刻只提交一个（接口整份替换，应答乱序会互相覆盖），
 * 关掉个性化以后首页缓存的个性化列表立刻作废。
 */
import { effectScope, nextTick, type Ref } from 'vue'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useContentFeedInvalidation } from '../../app/composables/content/useContentFeed'
import { useRecommendationPrivacy } from '../../app/composables/recommendation/useRecommendationPrivacy'
import { fetchPrivacySetting, updatePrivacySetting } from '../../app/features/recommendation/api/privacySetting'
import type { RecommendationPrivacySetting } from '../../app/features/recommendation/model/recommendation'

vi.mock('../../app/composables/auth/useAuthSession', async () => {
  const { ref } = await import('vue')
  const session = { isAuthenticated: ref(true), sessionKey: ref('1:7:USER') }
  return { useAuthSession: () => session }
})
vi.mock('../../app/composables/content/useContentFeed', () => {
  const invalidate = vi.fn()
  return { useContentFeedInvalidation: () => invalidate }
})
vi.mock('../../app/features/recommendation/api/privacySetting', () => ({
  fetchPrivacySetting: vi.fn(),
  updatePrivacySetting: vi.fn()
}))

const session = useAuthSession() as unknown as { isAuthenticated: Ref<boolean>, sessionKey: Ref<string> }
const invalidateFeeds = vi.mocked(useContentFeedInvalidation())
const fetchSetting = vi.mocked(fetchPrivacySetting)
const saveSetting = vi.mocked(updatePrivacySetting)

const ALL_ON: RecommendationPrivacySetting = { historyEnabled: true, personalizedEnabled: true }

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

describe('useRecommendationPrivacy', () => {
  let scope: ReturnType<typeof effectScope>

  async function setup() {
    scope = effectScope()
    const privacy = scope.run(() => useRecommendationPrivacy())!
    await privacy.load()
    return privacy
  }

  beforeEach(() => {
    fetchSetting.mockReset().mockResolvedValue(ALL_ON)
    saveSetting.mockReset().mockImplementation(async setting => setting)
    invalidateFeeds.mockReset()
    session.isAuthenticated.value = true
  })

  afterEach(() => scope?.stop())

  it('flips a switch right away and keeps what the server saved', async () => {
    const saved = deferred<RecommendationPrivacySetting>()
    saveSetting.mockReturnValueOnce(saved.promise)
    const privacy = await setup()

    const update = privacy.update('historyEnabled', false)
    expect(privacy.setting.value).toEqual({ historyEnabled: false, personalizedEnabled: true })
    expect(privacy.saving.value).toBe('historyEnabled')

    saved.resolve({ historyEnabled: false, personalizedEnabled: true })
    await update
    expect(saveSetting).toHaveBeenCalledWith({ historyEnabled: false, personalizedEnabled: true }, expect.anything())
    expect(privacy.saving.value).toBeNull()
  })

  it('flips the switch back when saving fails', async () => {
    saveSetting.mockRejectedValueOnce(new Error('boom'))
    const privacy = await setup()

    await privacy.update('personalizedEnabled', false)

    expect(privacy.setting.value).toEqual(ALL_ON)
    expect(invalidateFeeds).not.toHaveBeenCalled()
  })

  it('submits one change at a time', async () => {
    const saved = deferred<RecommendationPrivacySetting>()
    saveSetting.mockReturnValueOnce(saved.promise)
    const privacy = await setup()

    const first = privacy.update('historyEnabled', false)
    await privacy.update('personalizedEnabled', false)
    saved.resolve({ historyEnabled: false, personalizedEnabled: true })
    await first

    expect(saveSetting).toHaveBeenCalledOnce()
    expect(privacy.setting.value).toEqual({ historyEnabled: false, personalizedEnabled: true })
  })

  it('drops the cached home feeds only when personalisation changes', async () => {
    const privacy = await setup()

    await privacy.update('historyEnabled', false)
    expect(invalidateFeeds).not.toHaveBeenCalled()

    await privacy.update('personalizedEnabled', false)
    expect(invalidateFeeds).toHaveBeenCalledOnce()
  })

  it('does nothing before the setting is known or when nothing changes', async () => {
    fetchSetting.mockRejectedValueOnce(new Error('offline'))
    const privacy = await setup()
    await privacy.update('historyEnabled', false)
    expect(privacy.setting.value).toBeNull()

    await privacy.load()
    await privacy.update('historyEnabled', true)
    expect(saveSetting).not.toHaveBeenCalled()
  })

  it('reads the new account\'s switches after switching accounts', async () => {
    const privacy = await setup()
    const next = deferred<RecommendationPrivacySetting>()
    fetchSetting.mockReturnValueOnce(next.promise)

    session.sessionKey.value = '2:8:USER'
    await nextTick()
    // 新账号的开关读回来之前，不能还摆着上一个人的
    expect(privacy.setting.value).toBeNull()

    next.resolve({ historyEnabled: false, personalizedEnabled: false })
    await vi.waitFor(() => expect(privacy.setting.value).toEqual({ historyEnabled: false, personalizedEnabled: false }))
  })

  it('tracks pending and error state on initial load failure and clears error on retry success', async () => {
    const err = new Error('privacy offline')
    const retry = deferred<RecommendationPrivacySetting>()
    fetchSetting.mockRejectedValueOnce(err).mockReturnValueOnce(retry.promise)

    scope = effectScope()
    const privacy = scope.run(() => useRecommendationPrivacy())!
    await privacy.load()

    expect(privacy.setting.value).toBeNull()
    expect(privacy.error.value).toBe(err)
    expect(privacy.pending.value).toBe(false)

    const retrying = privacy.load()
    expect(privacy.pending.value).toBe(true)
    // Duplicate load while pending is ignored
    await privacy.load()
    expect(fetchSetting).toHaveBeenCalledTimes(2)

    retry.resolve(ALL_ON)
    await retrying

    expect(privacy.pending.value).toBe(false)
    expect(privacy.error.value).toBeNull()
    expect(privacy.setting.value).toEqual(ALL_ON)
  })
})
