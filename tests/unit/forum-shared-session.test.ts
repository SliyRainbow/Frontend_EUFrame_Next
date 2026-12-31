import { effectScope, ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { resetNuxtImportMocks, useState } from '#imports'
import { useForumBoards } from '../../app/composables/forum/useForumBoards'
import { useForumModeration } from '../../app/composables/forum/useForumModeration'
import type { ForumBoard } from '../../app/features/forum/api/forum'
import type { ForumModeratorScope } from '../../app/features/forum/api/moderation'

const api = vi.hoisted(() => ({ fetchForumBoards: vi.fn(), setForumBoardFollowing: vi.fn() }))
const moderationApi = vi.hoisted(() => ({ fetchModeratorScope: vi.fn(), moderateTopic: vi.fn(),
  applyForBoardModerator: vi.fn(), moderateAcceptReply: vi.fn(), moderateDeleteReply: vi.fn(), moderateHighlightReply: vi.fn() }))
vi.mock('../../app/features/forum/api/forum', () => api)
vi.mock('../../app/features/forum/api/moderation', () => moderationApi)
const session = { sessionKey: ref('A'), isAuthenticated: ref(true) }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))
const board = (name: string, followed = false) => ({ slug: 'general', name, followed, followCount: 1 } as ForumBoard)
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}
let scope: ReturnType<typeof effectScope>
let revision = 0
describe('shared forum data belongs to the current session', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    session.sessionKey.value = `A-${++revision}`
    session.isAuthenticated.value = true
    Object.values(api).forEach(mock => mock.mockReset())
    Object.values(moderationApi).forEach(mock => mock.mockReset())
    useState('forum-boards').value = []
    for (const key of ['forum-boards-loaded', 'forum-boards-pending', 'forum-boards-following', 'forum-moderator-scope-loaded']) {
      useState(key).value = false
    }
    useState('forum-moderator-scope').value = { siteWide: false, boardSlugs: [] }
    scope = effectScope()
  })
  afterEach(() => scope.stop())

  it('lets two consumers await the same board load instead of returning an empty directory early', async () => {
    const pending = deferred<ForumBoard[]>()
    api.fetchForumBoards.mockReturnValueOnce(pending.promise)
    const [card, editor] = scope.run(() => [useForumBoards(), useForumBoards()])!
    const first = card!.load()
    let secondDone = false
    const second = editor!.load().then(() => { secondDone = true })
    await flushPromises()
    expect(secondDone).toBe(false)
    pending.resolve([board('loaded')])
    await Promise.all([first, second])
    expect(editor!.boards.value[0]?.name).toBe('loaded')
    expect(api.fetchForumBoards).toHaveBeenCalledTimes(1)
  })

  it('drops a previous session board response and reloads followed state', async () => {
    const old = deferred<ForumBoard[]>()
    api.fetchForumBoards.mockReturnValueOnce(old.promise).mockResolvedValueOnce([board('new owner')])
    const directory = scope.run(() => useForumBoards())!
    const reading = directory.load()
    session.sessionKey.value = 'B'
    await directory.load()
    old.resolve([board('old owner', true)])
    await reading
    expect(directory.boards.value).toMatchObject([{ name: 'new owner', followed: false }])
    expect(api.fetchForumBoards.mock.calls[0]![0].signal.aborted).toBe(true)
  })

  it('cannot apply a previous account follow result to the new account directory', async () => {
    const pending = deferred<{ followed: boolean, count: number }>()
    api.fetchForumBoards.mockResolvedValue([board('loaded')])
    api.setForumBoardFollowing.mockReturnValueOnce(pending.promise)
    const directory = scope.run(() => useForumBoards())!
    await directory.load()
    const following = directory.setFollowing('general', true)
    session.sessionKey.value = 'B'
    expect(directory.boards.value).toEqual([])
    expect(directory.following.value).toBe(false)
    await directory.load()
    pending.resolve({ followed: true, count: 50 })
    expect(await following).toBeUndefined()
    expect(directory.boards.value[0]?.followed).toBe(false)
  })

  it('clears moderator authority synchronously and rejects a late privileged scope', async () => {
    const old = deferred<ForumModeratorScope>()
    moderationApi.fetchModeratorScope.mockResolvedValueOnce({ siteWide: true, boardSlugs: [] })
      .mockReturnValueOnce(old.promise).mockResolvedValueOnce({ siteWide: false, boardSlugs: [] })
    const moderation = scope.run(() => useForumModeration())!
    await moderation.load()
    expect(moderation.canModerate('general')).toBe(true)
    const reading = moderation.load(true)
    session.sessionKey.value = 'B'
    expect(moderation.canModerate('general')).toBe(false)
    expect(moderation.hasAnyAuthority.value).toBe(false)
    await moderation.load()
    old.resolve({ siteWide: true, boardSlugs: [] })
    await reading
    expect(moderation.siteWide.value).toBe(false)
  })

  it('does not report an old moderation action as the new session success', async () => {
    const pending = deferred<string>()
    moderationApi.moderateTopic.mockReturnValueOnce(pending.promise)
    const moderation = scope.run(() => useForumModeration())!
    const saving = moderation.runTopicAction('1', { kind: 'takeDown', reason: '广告' })
    session.isAuthenticated.value = false
    session.sessionKey.value = 'guest'
    expect(moderation.submitting.value).toBe(false)
    pending.resolve('Taken down')
    expect(await saving).toBeNull()
    expect(await moderation.runTopicAction('2', { kind: 'takeDown', reason: '广告' })).toBeNull()
    expect(moderationApi.moderateTopic).toHaveBeenCalledTimes(1)
  })
})
