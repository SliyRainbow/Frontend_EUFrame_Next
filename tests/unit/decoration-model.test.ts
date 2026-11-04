/**
 * 装扮的前端规则：与买家的关系（没有 / 限时可续 / 永久），以及衣柜按种类分组。
 * 付法、确认价与钱够不够是系统商城共用的，见 system-shop-wallet-price.test。
 */
import {
  ownershipOf,
  wardrobeByKind,
  type DecorationItem,
  type WardrobeItem
} from '../../app/features/decoration/model/decoration'

function item(overrides: Partial<DecorationItem> = {}): DecorationItem {
  return {
    id: '7', kind: 'AVATAR_FRAME', name: '樱花', description: null, imageUrl: '/api/uploads/frames/sakura.png',
    titleText: null, color: null, pricePoints: 500, priceAmount: '6.00', durationDays: 30, ...overrides
  }
}

function owned(entry: DecorationItem, expiresAt: string | null, active = true): WardrobeItem {
  return { item: entry, acquiredAt: '2026-10-01T00:00:00Z', expiresAt, active, equipped: false }
}

describe('decoration model', () => {
  it('knows whether the buyer can buy, renew or already owns it for good', () => {
    const frame = item()
    expect(ownershipOf('7', [])).toBe('none')
    expect(ownershipOf('7', [owned(frame, '2026-11-01T00:00:00Z')])).toBe('timed')
    // 过期的也是续费，不是重新买
    expect(ownershipOf('7', [owned(frame, '2026-09-01T00:00:00Z', false)])).toBe('timed')
    expect(ownershipOf('7', [owned(frame, null)])).toBe('permanent')
  })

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
