import { apiProblem } from '../fixtures/api-problem'
/**
 * 系统商城的传输契约。
 *
 * 钉住：路径与方法；购买带 Idempotency-Key 头、请求体只有装扮、付法与确认价（不带 userId）；
 * 金额归一成字符串、id 字符串化；外观在边界上过一道——不安全的头像框地址、不是 #rrggbb 的颜色都当没穿；
 * 价格变了、钱不够两种错误认得出来。
 */
import {
  equipDecoration,
  fetchAppearances,
  fetchShopItems,
  fetchWardrobe,
  isDecorationPriceChangedError,
  mapAppearance,
  purchaseDecoration,
  unequipDecoration
} from '../../app/features/decoration/api/decoration'
import {
  createCatalogItem,
  deleteCatalogItem,
  fetchCatalog,
  updateCatalogItem
} from '../../app/features/decoration/api/decoration-admin'
import { isInsufficientFundsError } from '../../app/features/system-shop/api/wallet-errors'
import { ApiError, type Fetcher } from '../../app/services/http'

interface RecordedOptions {
  method?: string
  body?: unknown
  query?: Record<string, unknown>
  headers?: Record<string, string>
}

function recordingFetcher<T>(data: T) {
  const calls: Array<{ url: string; options: RecordedOptions }> = []
  const fetcher = vi.fn(async (url: string, options: RecordedOptions) => {
    calls.push({ url, options })
    return data === undefined ? undefined : { data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

const FRAME_VIEW = {
  id: 7, kind: 'AVATAR_FRAME', name: '樱花', description: null, imageUrl: '/api/uploads/frames/sakura.png',
  titleText: null, color: null, pricePoints: 500, priceAmount: 6, durationDays: 30
}

describe('decoration api', () => {
  it('lists the shop shelf of one kind with ids and amounts as strings', async () => {
    const shelf = recordingFetcher({ content: [FRAME_VIEW], totalElements: 1, totalPages: 1, number: 0, size: 24 })

    const page = await fetchShopItems({ kind: 'AVATAR_FRAME', page: 1, size: 24 }, { fetcher: shelf.fetcher })

    expect(shelf.calls[0]).toMatchObject({ url: '/api/v1/decorations/shop', options: { query: { kind: 'AVATAR_FRAME', page: 1, size: 24 } } })
    expect(page.content[0]).toEqual({
      id: '7', kind: 'AVATAR_FRAME', name: '樱花', description: null, imageUrl: '/api/uploads/frames/sakura.png',
      titleText: null, color: null, pricePoints: 500, priceAmount: '6', durationDays: 30
    })
  })

  it('asks for a page of people at once and drops what is unsafe to draw', async () => {
    const batch = recordingFetcher({
      7: { avatarFrame: { itemId: 3, name: '樱花', imageUrl: '/api/uploads/frames/sakura.png' }, title: null },
      8: {
        avatarFrame: { itemId: 4, name: '坏图', imageUrl: 'javascript:alert(1)' },
        title: { itemId: 5, name: '元老', text: '元老', color: 'red;}body{display:none' }
      }
    })

    const appearances = await fetchAppearances(['7', '8'], { fetcher: batch.fetcher })

    expect(batch.calls[0]).toMatchObject({ url: '/api/v1/decorations/appearances', options: { query: { userIds: '7,8' } } })
    expect(appearances['7']?.avatarFrame).toEqual({ itemId: '3', name: '樱花', imageUrl: '/api/uploads/frames/sakura.png' })
    expect(appearances['8']).toEqual({ avatarFrame: null, title: null })
    expect(await fetchAppearances([], { fetcher: batch.fetcher })).toEqual({})
    expect(batch.calls).toHaveLength(1)
  })

  it('maps a missing appearance to wearing nothing', () => {
    expect(mapAppearance(null)).toEqual({ avatarFrame: null, title: null })
    // 头衔色会被拼进样式：不是小写 #rrggbb 的当作没穿
    expect(mapAppearance({ title: { itemId: 9, name: '元老', text: '元老', color: 'red' } }).title).toBeNull()
    expect(mapAppearance({ title: { itemId: 9, name: '元老', text: '元老', color: '#c27c00' } }).title)
      .toEqual({ itemId: '9', name: '元老', text: '元老', color: '#c27c00' })
  })

  it('buys with the idempotency key in the header and only what the buyer chose in the body', async () => {
    const buy = recordingFetcher({
      purchaseNo: 'D20261004080000abcd1234', itemId: 7, paymentMethod: 'BALANCE', paidPoints: null, paidAmount: 6, expiresAt: null
    })

    const receipt = await purchaseDecoration(
      { itemId: '7', paymentMethod: 'BALANCE', confirmedPrice: '6.00', idempotencyKey: 'click-1' },
      { fetcher: buy.fetcher }
    )

    expect(buy.calls[0]).toMatchObject({
      url: '/api/v1/me/decorations/purchases',
      options: {
        method: 'POST',
        body: { itemId: '7', paymentMethod: 'BALANCE', confirmedPrice: '6.00' },
        headers: { 'Idempotency-Key': 'click-1' }
      }
    })
    expect(receipt).toEqual({
      purchaseNo: 'D20261004080000abcd1234', itemId: '7', paymentMethod: 'BALANCE', paidPoints: null, paidAmount: '6', expiresAt: null
    })
  })

  it('reads the wardrobe and wears or takes off by slot', async () => {
    const wardrobe = recordingFetcher([{ item: FRAME_VIEW, acquiredAt: '2026-10-01T00:00:00Z', expiresAt: null, active: true, equipped: true }])
    const items = await fetchWardrobe({ fetcher: wardrobe.fetcher })
    expect(wardrobe.calls[0]?.url).toBe('/api/v1/me/decorations')
    expect(items[0]).toMatchObject({ item: { id: '7' }, equipped: true, active: true })

    const equip = recordingFetcher({ avatarFrame: { itemId: 7, name: '樱花', imageUrl: '/api/uploads/frames/sakura.png' } })
    await equipDecoration('7', { fetcher: equip.fetcher })
    expect(equip.calls[0]).toMatchObject({ url: '/api/v1/me/decorations/equipped', options: { method: 'PUT', body: { itemId: '7' } } })

    const unequip = recordingFetcher({})
    expect(await unequipDecoration('USER_TITLE', { fetcher: unequip.fetcher })).toEqual({ avatarFrame: null, title: null })
    expect(unequip.calls[0]).toMatchObject({ url: '/api/v1/me/decorations/equipped/USER_TITLE', options: { method: 'DELETE' } })
  })

  it('tells a changed price and a short wallet apart from other failures', () => {
    const priceChanged = new ApiError(409, 'changed', 'decoration.price_changed', apiProblem(409, 'decoration.price_changed', '价格有变动'))
    const shortWallet = new ApiError(400, 'short', 'wallet.balance_insufficient', apiProblem(400, 'wallet.balance_insufficient', '余额不足'))
    const owned = new ApiError(409, 'owned', 'decoration.already_owned', apiProblem(409, 'decoration.already_owned', '已拥有'))

    expect(isDecorationPriceChangedError(priceChanged)).toBe(true)
    expect(isDecorationPriceChangedError(owned)).toBe(false)
    expect(isInsufficientFundsError(shortWallet)).toBe(true)
    expect(isInsufficientFundsError(new Error('x'))).toBe(false)
  })

  it('manages the catalog: create carries the kind, update does not', async () => {
    const draft = {
      name: '星河', description: null, imageUrl: null, titleText: '星河', color: '#1565c0',
      pricePoints: null, priceAmount: '6.00', durationDays: null, listed: true, sortOrder: 0
    }
    const view = { ...FRAME_VIEW, id: 9, kind: 'USER_TITLE', imageUrl: null, titleText: '星河', color: '#1565c0', listed: true, sortOrder: 0, ownerCount: 0 }

    const create = recordingFetcher(view)
    expect(await createCatalogItem('USER_TITLE', draft, { fetcher: create.fetcher })).toMatchObject({ id: '9', listed: true, ownerCount: 0 })
    expect(create.calls[0]).toMatchObject({ url: '/api/v1/admin/decorations', options: { method: 'POST', body: { kind: 'USER_TITLE', item: draft } } })

    const update = recordingFetcher(view)
    await updateCatalogItem('9', draft, { fetcher: update.fetcher })
    expect(update.calls[0]).toMatchObject({ url: '/api/v1/admin/decorations/9', options: { method: 'PUT', body: draft } })

    const list = recordingFetcher({ content: [view], totalElements: 1, totalPages: 1, number: 0, size: 20 })
    await fetchCatalog({ kind: null, page: 1, size: 20 }, { fetcher: list.fetcher })
    expect(list.calls[0]?.options.query).toEqual({ page: 1, size: 20 })

    const remove = recordingFetcher(undefined)
    await deleteCatalogItem('9', { fetcher: remove.fetcher })
    expect(remove.calls[0]).toMatchObject({ url: '/api/v1/admin/decorations/9', options: { method: 'DELETE' } })
  })
})
