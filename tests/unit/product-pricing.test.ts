import { productPricing } from '../../app/features/commerce/presentation/product-pricing'
import type { ProductSku } from '../../app/features/commerce/model/product'

const sku: ProductSku = { id: '1', skuCode: null, displayName: '默认', imageUrl: null, priceAmount: '0.07', pricePoints: 1,
  regularPriceAmount: '0.10', regularPricePoints: 1,
  originalAmount: '99.00', active: true, acceptsMoney: true,
  acceptsPoints: true, stockQuantity: 10, position: 0 }

it('uses authoritative regular prices rather than a higher marketing reference price', () => {
  const result = productPricing(sku, 3, true)
  expect(result.amount).toBe('0.21')
  expect(result.originalAmount).toBe('0.30')
  expect(result.savedAmount).toBe('0.09')
  expect(result.savedPoints).toBeNull()
  expect(result.originalPoints).toBeNull()
})

it('never infers an original price from a rounded discounted price', () => {
  const result = productPricing({ ...sku, regularPriceAmount: null, regularPricePoints: null }, 2, true)
  expect(result.savedAmount).toBeNull()
  expect(result.savedPoints).toBeNull()
  expect(result.originalAmount).toBeNull()
})

it('keeps ordinary marked prices without presenting them as an applied promotion', () => {
  expect(productPricing(sku, 1, false)).toMatchObject({ originalAmount: '99.00', savedAmount: null, savedPoints: null })
  expect(productPricing({ ...sku, originalAmount: '0.01' }, 1, false).originalAmount).toBeNull()
})
