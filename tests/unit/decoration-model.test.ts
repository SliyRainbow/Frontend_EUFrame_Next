/**
 * 装扮的前端规则：衣柜按种类分组。
 * 付法、确认价与钱够不够是系统商城共用的，见 system-shop-wallet-price.test。
 */
import {
  wardrobeByKind,
  type DecorationItem,
  type WardrobeItem
} from '../../app/features/decoration/model/decoration'

function item(overrides: Partial<DecorationItem> = {}): DecorationItem {
  return {
    id: '7', kind: 'AVATAR_FRAME', name: '樱花', description: null, imageUrl: '/api/uploads/frames/sakura.png',
    titleText: null, color: null, pricePoints: 500, durationDays: 30, ...overrides
  }
}

function owned(entry: DecorationItem, expiresAt: string | null, active = true): WardrobeItem {
  return { item: entry, acquiredAt: '2026-10-01T00:00:00Z', expiresAt, active, equipped: false }
}

describe('decoration model', () => {
  it('groups the wardrobe by kind and keeps the order it came in', () => {
    const first = owned(item({ id: '1' }), null)
    const title = owned(item({ id: '2', kind: 'USER_TITLE' }), null)
    const second = owned(item({ id: '3' }), null)

    const groups = wardrobeByKind([first, title, second])

    expect(groups.AVATAR_FRAME.map(entry => entry.item.id)).toEqual(['1', '3'])
    expect(groups.USER_TITLE.map(entry => entry.item.id)).toEqual(['2'])
    expect(Object.keys(groups)).toEqual(['AVATAR_FRAME', 'USER_TITLE'])
  })
})
