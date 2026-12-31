import { effectScope } from 'vue'
import { useStorefrontProduct } from '../../app/composables/commerce/useStorefrontProduct'
import type { StorefrontProduct } from '../../app/features/commerce/model/storefront'

function product(id: string): StorefrontProduct {
  return {
    id, categoryId: null, title: id, subtitle: null, description: null, coverUrl: null, videoUrl: null, imageUrls: [],
    attributes: [], listedAt: null, merchantId: '1', merchantName: null, merchantAvatarUrl: null,
    minPriceAmount: null, minPricePoints: null, originalPoints: null, originalAmount: null, skuCount: 0, soldOut: true,
    productDiscount: null, skus: []
  }
}

describe('storefront detail request ownership', () => {
  it('discards the old product when a later navigation finishes first', async () => {
    let finish!: (value: StorefrontProduct) => void
    const scope = effectScope()
    const state = scope.run(() => useStorefrontProduct({ loader: async id => id === 'old'
      ? new Promise((resolve) => { finish = resolve })
      : product(id) }))!
    const old = state.fetchProduct('old')
    await state.fetchProduct('new')
    finish(product('old'))
    await old
    expect(state.product.value?.id).toBe('new')
    scope.stop()
  })

  it('supports retry after failure and prevents a disposed read from restoring content', async () => {
    let finish!: (value: StorefrontProduct) => void
    const loader = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(product('retry'))
      .mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
    const scope = effectScope()
    const state = scope.run(() => useStorefrontProduct({ loader }))!
    await state.fetchProduct('retry')
    expect(state.failed.value).toBe(true)
    expect(state.pending.value).toBe(false)
    await state.fetchProduct('retry')
    expect(state.product.value?.id).toBe('retry')
    expect(state.failed.value).toBe(false)
    const pending = state.fetchProduct('next')
    scope.stop()
    finish(product('next'))
    await pending
    expect(state.product.value).toBeNull()
  })
})
