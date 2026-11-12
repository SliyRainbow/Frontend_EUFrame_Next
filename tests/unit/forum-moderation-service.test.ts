/**
 * 版主治理服务的端点契约。
 *
 * 这一层最容易悄悄错：动作名与后端路径是一一对应的字符串，写错不会有类型错误，
 * 只会在点下按钮时 404（举报中心就吃过一次这个亏）。所以逐个动作断言路径与请求体。
 */
import { describe, expect, it, vi } from 'vitest'
import {
  applyForBoardModerator,
  fetchBoardModerators,
  fetchModerationQueue,
  fetchModeratorScope,
  moderateAcceptReply,
  moderateDeleteReply,
  moderateHighlightReply,
  moderateTopic,
  type ForumTopicModerationAction
} from '../../app/features/forum/api/forum-moderation'

function stub(payload: unknown = 'ok') {
  return vi.fn(async (_url: string, _options?: unknown) => ({ code: 200, message: 'ok', data: payload }))
}

describe('forum moderation service', () => {
  it('maps every topic action to its own endpoint', async () => {
    const cases: Array<[ForumTopicModerationAction, string, Record<string, unknown>]> = [
      [{ kind: 'review', approve: true }, 'review', { approve: true, reason: undefined }],
      [{ kind: 'pin', value: true }, 'pin', { value: true }],
      [{ kind: 'feature', value: false }, 'feature', { value: false }],
      [{ kind: 'lock', value: true }, 'lock', { value: true }],
      [{ kind: 'hide', reason: '广告' }, 'hide', { reason: '广告' }],
      [{ kind: 'restore' }, 'restore', {}],
      [{ kind: 'delete' }, 'delete', { reason: undefined }],
      [{ kind: 'move', board: 'water' }, 'move', { board: 'water' }]
    ]

    for (const [action, path, body] of cases) {
      const fetcher = stub('已处理')
      await moderateTopic('42', action, { fetcher: fetcher as never })
      expect(fetcher).toHaveBeenCalledTimes(1)
      const [url, options] = fetcher.mock.calls[0] as unknown as [string, { method: string, body: unknown }]
      expect(url).toBe(`/api/forum/moderation/topics/42/${path}`)
      expect(options.method).toBe('POST')
      expect(options.body).toEqual(body)
    }
  })

  it('returns the backend message so callers can toast it verbatim', async () => {
    const fetcher = stub('已在版内置顶')
    await expect(moderateTopic(7, { kind: 'pin', value: true }, { fetcher: fetcher as never }))
      .resolves.toBe('已在版内置顶')
  })

  it('drops whitespace-only reasons instead of sending blanks', async () => {
    const fetcher = stub('已删除')
    await moderateDeleteReply(9, '   ', { fetcher: fetcher as never })
    const [url, options] = fetcher.mock.calls[0] as unknown as [string, { body: { reason?: string } }]
    expect(url).toBe('/api/forum/moderation/replies/9/delete')
    expect(options.body.reason).toBeUndefined()
  })

  it('reads scope and board moderators from the public endpoints', async () => {
    const scopeFetcher = stub({ siteWide: false, boardSlugs: ['water'] })
    await expect(fetchModeratorScope({ fetcher: scopeFetcher as never }))
      .resolves.toEqual({ siteWide: false, boardSlugs: ['water'] })
    expect(scopeFetcher.mock.calls[0]?.[0]).toBe('/api/forum/moderation/scope')

    const listFetcher = stub([])
    await fetchBoardModerators('pony tips', { fetcher: listFetcher as never })
    // slug 进 URL 必须编码，否则带空格/中文的标识会拼出坏地址
    expect(listFetcher.mock.calls[0]?.[0]).toBe('/api/forum/moderation/boards/pony%20tips/moderators')
  })

  it('maps the reply-level and application endpoints', async () => {
    const highlight = stub('已设为精彩回复')
    await moderateHighlightReply(11, true, { fetcher: highlight as never })
    let call = highlight.mock.calls[0] as unknown as [string, { body: unknown }]
    expect(call[0]).toBe('/api/forum/moderation/replies/11/highlight')
    expect(call[1].body).toEqual({ value: true })

    const accept = stub('已采纳该回答')
    await moderateAcceptReply(42, 11, { fetcher: accept as never })
    expect(accept.mock.calls[0]?.[0]).toBe('/api/forum/moderation/topics/42/accept/11')

    const apply = stub('申请已提交，等待管理员处理')
    await expect(applyForBoardModerator('water', '  ', { fetcher: apply as never }))
      .resolves.toBe('申请已提交，等待管理员处理')
    call = apply.mock.calls[0] as unknown as [string, { body: unknown }]
    expect(call[0]).toBe('/api/forum/moderation/boards/water/apply')
    // 只有空白的理由不该占一条记录里的字段
    expect(call[1].body).toEqual({ reason: undefined })
  })

  it('passes the queue cursor through as a query parameter', async () => {
    const fetcher = stub({ pinned: [], items: [], nextCursor: null, hasMore: false })
    await fetchModerationQueue({ cursor: '99', size: 20 }, { fetcher: fetcher as never })
    const [url, options] = fetcher.mock.calls[0] as unknown as [string, { query: unknown }]
    expect(url).toBe('/api/forum/moderation/queue')
    expect(options.query).toEqual({ cursor: '99', size: 20 })
  })

  it('rejects a missing id before hitting the network', () => {
    const fetcher = stub()
    // id 校验在构造请求前同步抛出（调用方都在 async 里 await，所以仍然是一次 rejection）
    expect(() => moderateTopic('  ', { kind: 'lock', value: true }, { fetcher: fetcher as never }))
      .toThrow(/topic id/)
    expect(fetcher).not.toHaveBeenCalled()
  })
})
