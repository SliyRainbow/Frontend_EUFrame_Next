/**
 * 商户商品一体化发布与编辑工作台模型的单元测试。
 *
 * 覆盖主图介绍视频（videoUrl）在新建/编辑草稿还原、空值归一、上传中阻断提交及整体替换载荷中的行为。
 */
import { describe, expect, it } from 'vitest'
import {
  buildProductWorkspacePayload,
  createProductWorkspaceDraft,
  validateProductWorkspaceDraft
} from '../../app/features/commerce/model/merchantProductEditor'
import type { Product } from '../../app/features/commerce/model/product'

function sampleProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: '112',
    merchantId: '3',
    categoryId: '8',
    title: '《伟大战争：天角落日》桌游典藏版',
    subtitle: '含全套模型与战役册',
    description: '<p>正文说明</p>',
    coverUrl: '/api/v1/media/5697/content',
    videoUrl: '/api/v1/media/5698/content',
    imageUrls: ['/api/v1/media/5697/content', '/api/v1/media/9840/content'],
    attributes: [{ name: '人数', value: '2-4 人' }],
    status: 'LISTED',
    reviewNote: null,
    reviewedAt: null,
    listedAt: '2026-10-01T08:00:00Z',
    skus: [{
      id: '501',
      skuCode: 'GW-STD',
      displayName: '标准装',
      imageUrl: null,
      priceAmount: '168.00',
      pricePoints: null,
      originalAmount: '198.00',
      regularPriceAmount: '168.00',
      regularPricePoints: null,
      stockQuantity: 25,
      position: 0,
      active: true,
      acceptsMoney: true,
      acceptsPoints: false
    }],
    ...overrides
  }
}

describe('merchantProductEditor showcase video support', () => {
  it('hydrates videoUrl from existing product and serializes trimmed videoUrl in workspace payload', () => {
    const draft = createProductWorkspaceDraft(sampleProduct(), '默认规格')
    expect(draft.videoUrl).toBe('/api/v1/media/5698/content')

    const payload = buildProductWorkspacePayload(draft, '默认规格', false)
    expect(payload.videoUrl).toBe('/api/v1/media/5698/content')
    expect(payload.coverUrl).toBe('/api/v1/media/5697/content')
    expect(payload.imageUrls).toEqual(['/api/v1/media/5697/content', '/api/v1/media/9840/content'])
  })

  it('normalizes cleared or blank videoUrl to null for whole-replacement updates', () => {
    const draft = createProductWorkspaceDraft(sampleProduct(), '默认规格')
    draft.videoUrl = '   '

    const payload = buildProductWorkspacePayload(draft, '默认规格', true)
    expect(payload.videoUrl).toBeNull()
  })

  it('blocks saving and listing while media uploads are still in progress', () => {
    const draft = createProductWorkspaceDraft(sampleProduct(), '默认规格')
    expect(validateProductWorkspaceDraft(draft, false).canSubmitListing).toBe(true)

    const pending = validateProductWorkspaceDraft(draft, true)
    expect(pending.canSaveDraft).toBe(false)
    expect(pending.canSubmitListing).toBe(false)
  })
})
