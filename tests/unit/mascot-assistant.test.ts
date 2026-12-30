import { describe, expect, it, vi } from 'vitest'
import { extractSearchIntent, matchMascotKnowledge, queryMascotAssistant } from '../../app/features/mascot/model/assistant'
import {
  isMascotWorkspaceExcluded,
  resolveMascotRouteContext,
  resolveMascotSign,
  resolveMascotTapDialogue
} from '../../app/features/mascot/model/context'

describe('mascot context and sign derivation', () => {
  it('excludes private and workspace routes while allowing public, creator, and merchant browsing routes', () => {
    expect(isMascotWorkspaceExcluded('/admin/users')).toBe(true)
    expect(isMascotWorkspaceExcluded('/auth/qq/complete')).toBe(true)
    expect(isMascotWorkspaceExcluded('/messages')).toBe(true)
    expect(isMascotWorkspaceExcluded('/creator/new')).toBe(true)
    expect(isMascotWorkspaceExcluded('/creator/42')).toBe(true)
    expect(isMascotWorkspaceExcluded('/creator')).toBe(false)
    expect(isMascotWorkspaceExcluded('/creator/content')).toBe(false)
    expect(isMascotWorkspaceExcluded('/merchant')).toBe(false)
    expect(isMascotWorkspaceExcluded('/merchant/orders')).toBe(true)
    expect(isMascotWorkspaceExcluded('/merchant/promotions')).toBe(true)
    expect(isMascotWorkspaceExcluded('/merchant/products/new')).toBe(true)
    expect(isMascotWorkspaceExcluded('/merchant/finance')).toBe(true)
    expect(isMascotWorkspaceExcluded('/market/cart')).toBe(true)
    expect(isMascotWorkspaceExcluded('/account/orders/42')).toBe(true)
    expect(isMascotWorkspaceExcluded('/market/42')).toBe(false)
    expect(isMascotWorkspaceExcluded('/music/424')).toBe(false)
    expect(isMascotWorkspaceExcluded('/')).toBe(false)
  })

  it('derives contextual wooden sign labels and reading progress across routes', () => {
    expect(resolveMascotSign(resolveMascotRouteContext('/', 0, true))).toEqual({
      title: '抽取记忆',
      subtitle: '随机挑一份作品',
      action: 'random',
      progress: null
    })
    expect(resolveMascotSign(resolveMascotRouteContext('/music/424', 0.1, true))).toEqual({
      title: '开始聆听',
      subtitle: '定位到播放器',
      action: 'media',
      progress: null
    })
    expect(resolveMascotSign(resolveMascotRouteContext('/literature/18', 0.68, false))).toEqual({
      title: '已览 68%',
      subtitle: '点此回到顶部 ↑',
      action: 'top',
      progress: 0.68
    })
    expect(resolveMascotSign(resolveMascotRouteContext('/creator', 0, false))).toEqual({
      title: '创作助手',
      subtitle: '投稿规范与指引',
      action: 'ask',
      progress: null
    })
    expect(resolveMascotSign(resolveMascotRouteContext('/merchant/orders', 0, false))).toEqual({
      title: '掌柜助手',
      subtitle: '履约与经营指引',
      action: 'ask',
      progress: null
    })
    expect(resolveMascotTapDialogue(resolveMascotRouteContext('/creator'))).toContain('创作中心')
    expect(resolveMascotTapDialogue(resolveMascotRouteContext('/merchant'))).toContain('小铺')
  })
})

describe('mascot assistant knowledge and archive search', () => {
  it('answers curated site guidance questions with direct route links', () => {
    const upload = matchMascotKnowledge('请问怎么投稿上传作品？')
    expect(upload?.gesture).toBe('nod')
    expect(upload?.links).toEqual([{ label: '前往创作中心', to: '/creator' }])

    const about = matchMascotKnowledge('你好，你是谁呀？')
    expect(about?.gesture).toBe('greet')
    expect(about?.text).toContain('溯光')
  })

  it('extracts clean search keywords and content channel hints from natural queries', () => {
    expect(extractSearchIntent('帮我找一下《CODE PHANTOM》音乐')).toEqual({
      keyword: 'CODE PHANTOM',
      searchType: 'MUSIC'
    })
    expect(extractSearchIntent('搜一下 Rana Neida 游戏')).toEqual({
      keyword: 'Rana Neida',
      searchType: 'GAME'
    })
  })

  it('queries real search contract and maps matched works to route cards', async () => {
    const searchArchive = vi.fn(async () => ({
      content: [
        { id: '424', type: 'MUSIC' as const, title: 'CODE PHANTOM (feat. Blackened Blue)', summary: '', coverUrl: '', authorId: '42', authorNickname: '叨叨jess', authorAvatar: '', views: 148, likes: 3, comments: 2, favorites: 1, publishedAt: '2024-02-03', tags: [] }
      ],
      totalElements: 5
    }))

    const reply = await queryMascotAssistant('找一下《CODE PHANTOM》这首歌', { searchArchive })
    expect(searchArchive).toHaveBeenCalledWith(expect.objectContaining({
      keyword: 'CODE PHANTOM',
      type: 'MUSIC',
      page: 1,
      size: 4
    }))
    expect(reply.resources).toEqual([
      { id: '424', title: 'CODE PHANTOM (feat. Blackened Blue)', typeLabel: '音乐', to: '/music/424' }
    ])
    expect(reply.links[0]?.to).toBe('/search?q=CODE%20PHANTOM')
  })

  it('produces English signs, tap dialogues, quick-chip answers, and search replies in en-US without CJK characters', async () => {
    const CJK = /[\u4E00-\u9FFF]/

    const homeSign = resolveMascotSign(resolveMascotRouteContext('/', 0, true), undefined, 'en-US')
    expect(homeSign).toEqual({
      title: 'Random pick',
      subtitle: 'Pick a random work',
      action: 'random',
      progress: null
    })
    const scrollSign = resolveMascotSign(resolveMascotRouteContext('/literature/18', 0.68, false), undefined, 'en-US')
    expect(scrollSign).toEqual({
      title: 'Read 68%',
      subtitle: 'Back to top ↑',
      action: 'top',
      progress: 0.68
    })
    const tap = resolveMascotTapDialogue(resolveMascotRouteContext('/creator'), 0, undefined, 'en-US')
    expect(tap).toContain('creator workspace')
    expect(tap).not.toMatch(CJK)

    // Verify all en-US quick chips match knowledge rules and reply in English
    const upload = matchMascotKnowledge('How to submit', { mascotName: 'SuGuang' }, 'en-US')
    expect(upload?.links).toEqual([{ label: 'Go to Creator Workspace', to: '/creator' }])
    expect(upload?.text).not.toMatch(CJK)

    const market = matchMascotKnowledge('Merch market', { mascotName: 'SuGuang' }, 'en-US')
    expect(market?.links[0]?.to).toBe('/market')
    expect(market?.text).not.toMatch(CJK)

    const feedback = matchMascotKnowledge('Feedback', { mascotName: 'SuGuang' }, 'en-US')
    expect(feedback?.links[0]?.to).toBe('/community')
    expect(feedback?.text).not.toMatch(CJK)

    const searchArchive = vi.fn(async () => ({
      content: [
        { id: '424', type: 'MUSIC' as const, title: 'CODE PHANTOM' }
      ],
      totalElements: 1
    }))
    const searchReply = await queryMascotAssistant('Find CODE PHANTOM music', {
      locale: 'en-US',
      brand: { mascotName: 'SuGuang', locale: 'en-US' },
      searchArchive
    })
    expect(searchReply.text).not.toMatch(CJK)
    expect(searchReply.resources).toEqual([
      { id: '424', title: 'CODE PHANTOM', typeLabel: 'Music', to: '/music/424' }
    ])
    expect(searchReply.links[0]?.label).not.toMatch(CJK)
  })
})
