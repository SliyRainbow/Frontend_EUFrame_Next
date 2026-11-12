/**
 * 版块关注：按意图走 PUT / DELETE（幂等），不翻转；成功后就地更新共享的版块目录，
 * 版块卡、发帖表单看到的是同一份。同一时刻只提交一次。
 */
import { effectScope, ref } from 'vue'
import { useState } from '#imports'
import { useForumBoards } from '../../app/composables/forum/useForumBoards'
import { setForumBoardFollowing, type ForumBoard } from '../../app/features/forum/api/forum'
import type { Fetcher } from '../../app/services/http'

vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => ({ sessionKey: ref('board-user'), isAuthenticated: ref(true) })
}))

function recordingFetcher(respond: (method: string) => unknown) {
  const calls: Array<{ url: string, method: string }> = []
  const fetcher = vi.fn(async (url: string, options: { method?: string }) => {
    const method = options?.method ?? 'GET'
    calls.push({ url, method })
    return { code: 200, data: respond(method) }
  })
  return { calls, fetcher }
}

function board(slug: string, followed: boolean, followCount: number): ForumBoard {
  return { slug, followed, followCount } as ForumBoard
}

describe('setForumBoardFollowing', () => {
  it('follows with PUT and unfollows with DELETE, keeping the slug inside its path segment', async () => {
    const { calls, fetcher } = recordingFetcher(method => ({ followed: method === 'PUT', count: 3 }))

    await expect(setForumBoardFollowing('mlp/fan', true, { fetcher: fetcher as unknown as Fetcher }))
      .resolves.toEqual({ followed: true, count: 3 })
    await setForumBoardFollowing('mlp', false, { fetcher: fetcher as unknown as Fetcher })

    expect(calls).toEqual([
      { url: '/api/forum/boards/mlp%2Ffan/follow', method: 'PUT' },
      { url: '/api/forum/boards/mlp/follow', method: 'DELETE' }
    ])
  })
})

describe('useForumBoards().setFollowing', () => {
  let scope: ReturnType<typeof effectScope>

  afterEach(() => scope?.stop())

  it('asks for the given state and writes the answer into the boards every caller shares', async () => {
    const { calls, fetcher } = recordingFetcher(method => ({ followed: method === 'PUT', count: method === 'PUT' ? 6 : 5 }))
    ;(globalThis as Record<string, unknown>).$fetch = fetcher
    useState<ForumBoard[]>('forum-boards').value = [board('mlp', false, 5), board('art', true, 2)]
    scope = effectScope()
    const [card, form] = scope.run(() => [useForumBoards(), useForumBoards()])!

    await card!.setFollowing('mlp', true)
    expect(form!.findBySlug('mlp')).toMatchObject({ followed: true, followCount: 6 })

    await card!.setFollowing('mlp', false)
    expect(form!.findBySlug('mlp')).toMatchObject({ followed: false, followCount: 5 })

    expect(calls.map(call => call.method)).toEqual(['PUT', 'DELETE'])
    expect(form!.findBySlug('art')).toMatchObject({ followed: true, followCount: 2 })
  })

  it('sends one request at a time', async () => {
    let release!: () => void
    const fetcher = vi.fn(() => new Promise(resolve => {
      release = () => resolve({ code: 200, data: { followed: true, count: 1 } })
    }))
    ;(globalThis as Record<string, unknown>).$fetch = fetcher
    useState<ForumBoard[]>('forum-boards').value = [board('mlp', false, 0)]
    scope = effectScope()
    const boards = scope.run(() => useForumBoards())!

    const first = boards.setFollowing('mlp', true)
    await boards.setFollowing('mlp', true)
    release()
    await first

    expect(fetcher).toHaveBeenCalledOnce()
  })
})
