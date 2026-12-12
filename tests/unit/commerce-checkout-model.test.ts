/**
 * 结算模型：怎么拆单、能用什么付、各种付法下付多少。
 *
 * 钉住：拆单与后端同口径（按商户、保持顺序）；能不能用某种方式付与订单中心同口径（整单每行都有那种价）；
 * 现金类付法里只收积分的那几张单照旧用积分付；每张单的钱数只取后端报价（含运费、满减），没有报价不给合计；
 * 不知道余额 / 积分时不拦（交给后端判），知道了不够就置灰并说明原因。
 */
import type { CartItem } from '../../app/features/commerce/model/cart'
import {
  applyQuotes,
  CHECKOUT_PAY_METHODS,
  defaultPayMethod,
  freeShippingGap,
  groupPayability,
  groupsFromCart,
  groupsFromProduct,
  itemCount,
  payMethodOptions,
  quoteFor,
  settlementCurrency,
  unpayableGroups,
  type CheckoutGroup,
  type CheckoutLine
} from '../../app/features/commerce/model/checkout'
import type { StorefrontProduct } from '../../app/features/commerce/model/storefront'
import { maskPhone } from '../../app/features/commerce/presentation/shippingAddress'
import { quoteForGroup, quotesForGroups } from '../fixtures/checkout-quotes'

function cartItem(overrides: Partial<CartItem> = {}): CartItem {
  return {
    itemId: '11', skuId: '21', productId: '31', productTitle: '亚克力立牌', coverUrl: 'https://cdn.example.com/a.png',
    skuName: '标准款', priceAmount: '39.90', pricePoints: null, quantity: 2, merchantId: '41', merchantName: '周边小铺', merchantAvatarUrl: null,
    available: true, unavailableReason: null,
    ...overrides
  }
}

function line(overrides: Partial<CheckoutLine> = {}): CheckoutLine {
  return {
    key: 'l1', skuId: 's1', productId: 'p1', title: '立牌', skuName: null, imageUrl: null,
    unitAmount: '10.00', unitPoints: null, quantity: 1,
    ...overrides
  }
}

function group(merchantId: string, lines: CheckoutLine[]): CheckoutGroup {
  return { merchantId, merchantName: `店 ${merchantId}`, merchantAvatarUrl: null, lines }
}

function product(overrides: Partial<StorefrontProduct> = {}): StorefrontProduct {
  return {
    id: '100', categoryId: null, title: '手办', subtitle: null, description: null,
    coverUrl: 'https://cdn.example.com/cover.png', videoUrl: null, imageUrls: [], attributes: [], originalPoints: null, originalAmount: null, skuCount: 2,
    listedAt: null, merchantId: '41', merchantName: '周边小铺', merchantAvatarUrl: null, minPriceAmount: '30.00', minPricePoints: null, soldOut: false,
    productDiscount: null,
    skus: [
      { regularPriceAmount: '30.00', regularPricePoints: 300, id: 's1', skuCode: null, displayName: '默认', imageUrl: null, priceAmount: '30.00', pricePoints: 300,
        originalAmount: null, stockQuantity: 5, position: 0, active: true, acceptsMoney: true, acceptsPoints: true },
      { regularPriceAmount: '45.00', regularPricePoints: null, id: 's2', skuCode: null, displayName: '限定', imageUrl: 'https://cdn.example.com/s2.png', priceAmount: '45.00',
        pricePoints: null, originalAmount: null, stockQuantity: 0, position: 1, active: true, acceptsMoney: true, acceptsPoints: false }
    ],
    ...overrides
  }
}

describe('checkout grouping', () => {
  it('splits the cart by merchant in cart order, the way the server splits orders', () => {
    const groups = groupsFromCart([
      cartItem(),
      cartItem({ itemId: '12', skuId: '22', merchantId: '42', merchantName: '另一家' }),
      cartItem({ itemId: '13', skuId: '23', productTitle: '徽章' })
    ])

    expect(groups.map((g) => g.merchantId)).toEqual(['41', '42'])
    expect(groups[0]!.lines.map((l) => l.key)).toEqual(['11', '13'])
    expect(groups[0]!.lines[0]).toMatchObject({ skuId: '21', unitAmount: '39.90', imageUrl: 'https://cdn.example.com/a.png' })
    expect(itemCount(groups)).toBe(6)
  })

  it('turns a buy-now selection into one line, falling back to the cover for a variant without its own image', () => {
    expect(groupsFromProduct(product(), 's1', 3)[0]!.lines[0]).toMatchObject({
      key: 's1', quantity: 3, imageUrl: 'https://cdn.example.com/cover.png', unitPoints: 300
    })
    expect(groupsFromProduct(product(), 's2', 1)[0]!.lines[0]!.imageUrl).toBe('https://cdn.example.com/s2.png')
    // 规格已下架：没有可结算的行，而不是凭空编一行
    expect(groupsFromProduct(product(), 'gone', 1)).toEqual([])
  })
})

describe('checkout payability and quotes', () => {
  it('reads a group as payable by a currency only when every line carries that price', () => {
    expect(groupPayability(group('41', [line({ unitAmount: '1.00', unitPoints: 10 }), line({ unitAmount: '2.00' })])))
      .toEqual({ cash: true, points: false })
    // 同一家店里只收现金 + 只收积分：建出来的单两种都付不掉，要在结算前拦下
    const mixed = group('41', [line({ unitAmount: '1.00' }), line({ unitAmount: null, unitPoints: 50 })])
    expect(unpayableGroups([mixed])).toEqual([mixed])
    expect(quoteFor([mixed], quotesForGroups([mixed]), 'CASH')).toBeNull()
  })

  it('pays cash groups in money and points-only groups in points under a cash method, summing exactly', () => {
    const groups = [
      group('41', [line({ unitAmount: '39.90', quantity: 2 }), line({ unitAmount: '10.10' })]),
      group('42', [line({ unitAmount: null, unitPoints: 300, quantity: 2 })])
    ]
    const quotes = quotesForGroups(groups)

    expect(quoteFor(groups, quotes, 'CASH')).toEqual({ amount: '89.90', points: 600 })
    expect(quoteFor(groups, quotes, 'BALANCE')).toEqual({ amount: '89.90', points: 600 })
    // 积分支付要每一张单都收积分
    expect(quoteFor(groups, quotes, 'POINTS')).toBeNull()
  })

  it('treats a dual-priced order as cash under cash methods and as points under points', () => {
    const groups = [group('41', [line({ unitAmount: '30.00', unitPoints: 300, quantity: 2 })])]

    expect(quoteFor(groups, quotesForGroups(groups), 'CASH')).toEqual({ amount: '60.00', points: 0 })
    expect(quoteFor(groups, quotesForGroups(groups), 'POINTS')).toEqual({ amount: null, points: 600 })
  })

  it('cannot pay a points-only checkout with money', () => {
    const groups = [group('41', [line({ unitAmount: null, unitPoints: 100 })])]
    expect(quoteFor(groups, quotesForGroups(groups), 'CASH')).toBeNull()
  })

  it('takes every order total from the quote, shipping and discount included, and gives none without one', () => {
    const shop = group('41', [line({ unitAmount: '52.00', unitPoints: 520, quantity: 2 })])
    const quote = quoteForGroup(shop, { discountAmount: '10.00', shippingAmount: '8.00', shippingPoints: 80 })

    // 现金：104 − 10 + 8；积分：1040 + 80（满减不减积分）
    expect(quoteFor([shop], [quote], 'BALANCE')).toEqual({ amount: '102.00', points: 0 })
    expect(quoteFor([shop], [quote], 'POINTS')).toEqual({ amount: null, points: 1120 })
    // 报价还没到（或缺了这家店的）就不给合计，而不是拿行价自己加一个
    expect(quoteFor([shop], null, 'CASH')).toBeNull()
    expect(quoteFor([shop], [], 'CASH')).toBeNull()
  })

  it('shows each line at the price the order will snapshot, as quoted', () => {
    const shop = group('41', [line({ skuId: 's1', unitAmount: '39.90', unitPoints: 400 }), line({ key: 'l2', skuId: 's2', unitAmount: '9.90' })])
    const quote = quoteForGroup(shop)
    quote.lines = [{ skuId: 's1', unitAmount: '31.92', unitPoints: 320, quantity: 1 }]

    const [priced] = applyQuotes([shop], [quote])
    // 限时折扣刚开始：报价里的折后价顶替页面早先拿到的价；报价里没有的行照旧
    expect(priced!.lines.map((item) => [item.unitAmount, item.unitPoints])).toEqual([['31.92', 320], ['9.90', null]])
    expect(applyQuotes([shop], null)).toEqual([shop])
  })

  it('tells how much more buys free shipping, after the discount and only while shipping is charged', () => {
    const shop = group('41', [line({ unitAmount: '52.00', unitPoints: 520, quantity: 2 })])
    const charged = quoteForGroup(shop, {
      discountAmount: '10.00', shippingAmount: '8.00', shippingPoints: 80,
      freeShippingOverAmount: '99.00', freeShippingOverPoints: 2000
    })

    // 104 − 10 = 94，差 5 元；积分 1040，差 960
    expect(freeShippingGap(charged, 'cash')).toBe('5.00')
    expect(freeShippingGap(charged, 'points')).toBe(960)
    expect(freeShippingGap({ ...charged, shippingAmount: '0' }, 'cash')).toBeNull()
    expect(freeShippingGap({ ...charged, freeShippingOverAmount: null }, 'cash')).toBeNull()
    expect(freeShippingGap({ ...charged, shippingPoints: 0 }, 'points')).toBeNull()
  })

  it('settles each group in one currency per method — the one its line totals are shown in', () => {
    const dual = group('41', [line({ unitAmount: '30.00', unitPoints: 300 })])
    const pointsOnly = group('42', [line({ unitAmount: null, unitPoints: 100 })])
    const cashOnly = group('43', [line({ unitAmount: '10.00' })])
    const mixed = group('44', [line({ unitAmount: '1.00' }), line({ unitAmount: null, unitPoints: 50 })])

    expect([settlementCurrency(dual, 'BALANCE'), settlementCurrency(dual, 'CASH'), settlementCurrency(dual, 'POINTS')])
      .toEqual(['cash', 'cash', 'points'])
    // 现金类付法下只收积分的组照旧付积分
    expect([settlementCurrency(pointsOnly, 'CASH'), settlementCurrency(pointsOnly, 'POINTS')]).toEqual(['points', 'points'])
    expect([settlementCurrency(cashOnly, 'CASH'), settlementCurrency(cashOnly, 'POINTS')]).toEqual(['cash', null])
    expect(CHECKOUT_PAY_METHODS.map((method) => settlementCurrency(mixed, method))).toEqual([null, null, null])
  })
})

describe('pay method options', () => {
  const cashOnly = [group('41', [line({ unitAmount: '40.00' })])]
  const cashQuotes = quotesForGroups(cashOnly)

  it('greys out the wallet when the balance is short and falls back to online payment', () => {
    const options = payMethodOptions(cashOnly, cashQuotes, { balance: '39.99', points: 1000 })

    expect(options.map((o) => [o.method, o.available, o.reason])).toEqual([
      ['BALANCE', false, 'insufficient'],
      ['CASH', true, null],
      ['POINTS', false, 'unsupported']
    ])
    expect(defaultPayMethod(options)).toBe('CASH')
    expect(defaultPayMethod(payMethodOptions(cashOnly, cashQuotes, { balance: '40.00', points: 0 }))).toBe('BALANCE')
  })

  it('checks the balance against the total with shipping, not the goods alone', () => {
    const withShipping = [quoteForGroup(cashOnly[0]!, { shippingAmount: '8.00' })]

    expect(payMethodOptions(cashOnly, withShipping, { balance: '40.00', points: 0 })[0])
      .toMatchObject({ method: 'BALANCE', available: false, reason: 'insufficient' })
    expect(payMethodOptions(cashOnly, withShipping, { balance: '48.00', points: 0 })[0])
      .toMatchObject({ method: 'BALANCE', available: true, quote: { amount: '48.00', points: 0 } })
  })

  it('checks points for points payments and for the points part of a cash checkout', () => {
    const pointsOnly = [group('41', [line({ unitAmount: null, unitPoints: 500 })])]
    expect(payMethodOptions(pointsOnly, quotesForGroups(pointsOnly), { balance: null, points: 499 })[2]).toMatchObject({ available: false, reason: 'insufficient' })
    expect(payMethodOptions(pointsOnly, quotesForGroups(pointsOnly), { balance: null, points: '499' })[2]).toMatchObject({ available: false, reason: 'insufficient' })
    expect(payMethodOptions(pointsOnly, quotesForGroups(pointsOnly), { balance: null, points: '500' })[2]).toMatchObject({ available: true })
    expect(payMethodOptions(pointsOnly, quotesForGroups(pointsOnly), { balance: null, points: '9223372036854775807' })[2]).toMatchObject({ available: true })
    expect(defaultPayMethod(payMethodOptions(pointsOnly, quotesForGroups(pointsOnly), { balance: null, points: 500 }))).toBe('POINTS')

    const mixed = [cashOnly[0]!, group('42', [line({ unitAmount: null, unitPoints: 500 })])]
    expect(payMethodOptions(mixed, quotesForGroups(mixed), { balance: '100.00', points: 10 })[1]).toMatchObject({ method: 'CASH', available: false, reason: 'insufficient' })
  })

  it('does not block on a wallet it has not seen yet — the server checks again anyway', () => {
    const options = payMethodOptions(cashOnly, cashQuotes, { balance: null, points: null })
    expect(options[0]).toMatchObject({ method: 'BALANCE', available: true })
  })

  it('has no default when nothing can pay, nor before the quote arrives', () => {
    const pointsOnly = [group('41', [line({ unitAmount: null, unitPoints: 500 })])]
    expect(defaultPayMethod(payMethodOptions(pointsOnly, quotesForGroups(pointsOnly), { balance: '0.00', points: 0 }))).toBeNull()
    expect(defaultPayMethod(payMethodOptions(cashOnly, null, { balance: '100.00', points: 0 }))).toBeNull()
  })
})

describe('maskPhone', () => {
  it('keeps the first three and last four digits and leaves short numbers alone', () => {
    expect(maskPhone('18112346959')).toBe('181****6959')
    expect(maskPhone(' 12345 ')).toBe('12345')
  })
})
