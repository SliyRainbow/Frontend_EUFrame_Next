/**
 * i18n 结构镜像测试。
 *
 * 拆分到 4 个子模块（core / layout / account / content）后，zh-CN 和 en-US 必须保持
 * 完全一致的 key 树。任何一边新增/删除 key 都应同步——这个测试就是这道防线。
 *
 * 不比对**值**（一个中文一个英文，必然不同）；只比对**结构**：
 * 同样的对象路径、同样的叶子位置、同样的数组长度。
 */
import { describe, expect, it } from 'vitest'
import zhCN from '../../app/i18n/locales/zh-CN'
import zhCNAdmin from '../../app/i18n/locales/zh-CN/admin'
import zhCNMerchant from '../../app/i18n/locales/zh-CN/merchant'
import enUS from '../../app/i18n/locales/en-US'
import enUSAdmin from '../../app/i18n/locales/en-US/admin'
import enUSMerchant from '../../app/i18n/locales/en-US/merchant'
import type { ContentArticleDetail } from '../../app/features/content/model/article'
import { formatCount, formatLiteratureWords, mapContentToVideoCard } from '../../app/features/content/presentation/feedMappers'
import { buildContentActions, formatContentCount, mapContentAuthor } from '../../app/features/content/presentation/detailPresentation'
import { buildOpenApiReferenceCatalog, resolveOpenApiEndpointDetail } from '../../app/features/content/presentation/openApiReference'
import { resolveMascotRouteContext, resolveMascotSign, resolveMascotTapDialogue } from '../../app/features/mascot/model/context'
import { matchMascotKnowledge } from '../../app/features/mascot/model/assistant'

type Tree = string | string[] | { [k: string]: Tree }

function shape(node: unknown): unknown {
  if (Array.isArray(node)) {
    return { __array_length__: node.length }
  }
  if (node && typeof node === 'object') {
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(node).sort()) {
      out[key] = shape((node as Record<string, unknown>)[key])
    }
    return out
  }
  // 字符串叶子统一抹平为 'leaf'，让形状对比不被值打扰
  return typeof node === 'string' ? '<leaf>' : typeof node
}

function flatKeys(node: Tree, prefix = ''): string[] {
  if (Array.isArray(node)) return [prefix]
  if (typeof node === 'object' && node !== null) {
    return Object.keys(node).flatMap(k => flatKeys((node as Record<string, Tree>)[k]!, prefix ? `${prefix}.${k}` : k))
  }
  return [prefix]
}

describe('i18n locale structures stay mirrored', () => {
  it('zh-CN and en-US share the same key shape', () => {
    expect(shape(zhCN)).toEqual(shape(enUS))
    expect(shape(zhCNAdmin)).toEqual(shape(enUSAdmin))
    expect(shape(zhCNMerchant)).toEqual(shape(enUSMerchant))
  })

  it('every zh-CN key has a matching en-US key', () => {
    for (const [zhTree, enTree] of [
      [zhCN, enUS],
      [zhCNAdmin, enUSAdmin],
      [zhCNMerchant, enUSMerchant]
    ] as const) {
      const zhKeys = new Set(flatKeys(zhTree as Tree))
      const enKeys = new Set(flatKeys(enTree as Tree))

      const missingInEn = [...zhKeys].filter(k => !enKeys.has(k))
      const missingInZh = [...enKeys].filter(k => !zhKeys.has(k))

      expect(missingInEn).toEqual([])
      expect(missingInZh).toEqual([])
    }
  })

  it('arrays (e.g. month names, weekdays) have identical lengths', () => {
    const monthsZh = (zhCN as { checkIn: { monthNames: string[] } }).checkIn.monthNames
    const monthsEn = (enUS as { checkIn: { monthNames: string[] } }).checkIn.monthNames
    expect(monthsZh.length).toBe(12)
    expect(monthsEn.length).toBe(12)

    const weekdaysZh = (zhCN as { checkIn: { weekdays: string[] } }).checkIn.weekdays
    const weekdaysEn = (enUS as { checkIn: { weekdays: string[] } }).checkIn.weekdays
    expect(weekdaysZh.length).toBe(7)
    expect(weekdaysEn.length).toBe(7)
  })

  it('audited presentation helpers emit zero CJK characters in en-US locale', () => {
    const CJK = /[\u4E00-\u9FFF]/

    expect(formatCount(12500, 'en-US')).toBe('12.5K')
    expect(formatLiteratureWords(24500, 'en-US')).toBe('24.5K words')
    expect(formatContentCount(18000, 'en-US')).toBe('18K')

    const videoCard = mapContentToVideoCard({
      id: '10',
      type: 'VIDEO',
      title: 'Demo',
      viewCount: 15000,
      likeCount: 1200,
      commentCount: 30,
      favoriteCount: 50,
      authorId: '1',
      authorNickname: 'Alice',
      authorAvatar: '',
      coverUrl: '',
      createdAt: '2026-01-01',
      summary: '',
      tags: []
    }, 'en-US')
    expect(videoCard.plays).toBe('15K')
    expect(videoCard.plays).not.toMatch(CJK)

    const sampleArticle: ContentArticleDetail = {
      id: '1',
      authorId: '1',
      type: 'VIDEO',
      status: 'PUBLISHED',
      visibility: 'PUBLIC',
      title: 'Demo',
      summary: '',
      bodyHtml: '',
      rating: 'GENERAL',
      publishedAt: '2026-01-01',
      updatedAt: '2026-01-01',
      version: 1,
      tags: [],
      taxonomy: [],
      cover: null,
      author: { id: '1', displayName: 'Alice', avatarUrl: '' },
      stats: { views: 1000, likes: 12000, favorites: 1500, comments: 42 },
      content: { kind: 'VIDEO', episodes: [] }
    }
    const author = mapContentAuthor(sampleArticle, 'en-US')
    expect(author.bio).toBe('')
    for (const stat of author.stats) {
      expect(stat.label).not.toMatch(CJK)
      expect(stat.value).not.toMatch(CJK)
    }

    const actions = buildContentActions(sampleArticle, true, 'en-US')
    for (const action of actions) {
      expect(action.label).not.toMatch(CJK)
      expect(action.count ?? '').not.toMatch(CJK)
    }

    const openApiCatalog = buildOpenApiReferenceCatalog({
      openapi: '3.0.1',
      info: { title: 'API', version: '1.0.0' },
      paths: {
        '/api/v1/demo': {
          get: {
            summary: 'Demo',
            parameters: [
              { name: 'limit', in: 'query', schema: { type: 'integer', default: 10, minimum: 1, maximum: 50, enum: ['10', '20'] } }
            ],
            responses: { 200: { description: 'OK' } }
          }
        }
      }
    }, 'en-US')
    for (const domain of openApiCatalog.domains) {
      expect(domain.title).not.toMatch(CJK)
      expect(domain.description).not.toMatch(CJK)
    }
    const endpoint = openApiCatalog.domains[0]!.endpoints[0]!
    const detail = resolveOpenApiEndpointDetail(endpoint, openApiCatalog.schemas, 'en-US')
    for (const param of detail.parameters) {
      expect(param.constraints).not.toMatch(CJK)
    }

    const sign = resolveMascotSign(resolveMascotRouteContext('/music/1', 0.1, false), undefined, 'en-US')
    expect(sign.title).not.toMatch(CJK)
    expect(sign.subtitle).not.toMatch(CJK)
    expect(resolveMascotTapDialogue(resolveMascotRouteContext('/music/1'), 0, undefined, 'en-US')).not.toMatch(CJK)
    const knowledge = matchMascotKnowledge('How to submit', undefined, 'en-US')
    expect(knowledge?.text ?? '').not.toMatch(CJK)
  })

  it('newly localized security, share poster, user fallback, and API fallback keys emit zero CJK in en-US', () => {
    const CJK_OR_FULLWIDTH = /[\u4E00-\u9FFF，：]/
    const enMessages = enUS as Record<string, unknown>
    const zhMessages = zhCN as Record<string, unknown>
    const resolve = (tree: Record<string, unknown>, path: string): unknown =>
      path.split('.').reduce<unknown>((node, key) =>
        node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined, tree)

    const keys = [
      'account.security.hero.prompt',
      'account.security.hero.checklistLabel',
      'literature.detail.posterChapterCount',
      'music.detail.posterTrackCount',
      'music.detail.notFound',
      'sharePoster.attributeTag',
      'common.userFallback',
      'api.content.abortMediaUploadSession',
      'api.content.completeMediaUploadSession',
      'api.content.getMediaUploadSession',
      'api.content.listMediaUploadParts',
      'api.interaction.collectArticle',
      'api.interaction.comments',
      'api.interaction.deleteComment',
      'api.interaction.editComment',
      'api.interaction.fetchCollectionStatus',
      'api.interaction.fetchLikeStatus',
      'api.interaction.likeArticle',
      'api.interaction.likeComment',
      'api.interaction.pinComment',
      'api.interaction.postComment',
      'api.interaction.uncollectArticle',
      'api.interaction.unlikeArticle',
      'api.interaction.unlikeComment',
      'api.interaction.unpinComment',
      'messages.notifications.types.ARTICLE_LIKE',
      'messages.notifications.types.ARTICLE_COMMENT_LIKE'
    ]

    for (const key of keys) {
      const zhVal = resolve(zhMessages, key)
      const enVal = resolve(enMessages, key)
      expect(typeof zhVal, `zh-CN missing ${key}`).toBe('string')
      expect(typeof enVal, `en-US missing ${key}`).toBe('string')
      expect(enVal as string, `en-US CJK/full-width leak in ${key}`).not.toMatch(CJK_OR_FULLWIDTH)
    }
  })
})
