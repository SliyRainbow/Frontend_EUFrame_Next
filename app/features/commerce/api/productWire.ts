import { normalizeId, type ApiId } from '../../../utils/id'
import { normalizeAmount, type ApiAmount } from '../../../utils/amount'
import type { AdminProduct, Product, ProductSku } from '../model/product'

/**
 * Product 视图的线上形态 → 模型映射。
 *
 * <p>merchant-product（商户）与 product-review（平台后台）返回同一份商品视图，
 * 归一规则只写这一处：各写一遍，id/金额的边界处理迟早分叉——
 * 店面的 storefront.ts 已经踩过一次"详情页 skuId 是字符串、接口回来是数字"的坑。</p>
 *
 * <p>线上形态：id 可能是 JSON number（Jackson 对 Long 的默认序列化），
 * BigDecimal 金额可能是 JSON number；imageUrl 这类 string|null 字段没有
 * number 问题，随展开符透传。</p>
 */
export type ProductSkuWire = Omit<ProductSku, 'id' | 'priceAmount' | 'originalAmount' | 'regularPriceAmount'> & {
  id: ApiId
  priceAmount: ApiAmount
  originalAmount: ApiAmount
  regularPriceAmount: ApiAmount
}

export type ProductWire = Omit<Product, 'id' | 'merchantId' | 'categoryId' | 'videoUrl' | 'skus' | 'imageUrls' | 'attributes'> & {
  id: ApiId
  merchantId: ApiId
  categoryId: ApiId | null
  videoUrl?: Product['videoUrl'] | null
  skus: ProductSkuWire[]
  /** 图册与参数是 V59 才加的字段，灰度期可能打到旧后端，按"可能没有"处理（同 storefront.ts）。 */
  imageUrls?: Product['imageUrls'] | null
  attributes?: Product['attributes'] | null
}

/** 后台视角比商户视角多一个处置人，同样需要字符串化。 */
export type AdminProductWire = ProductWire & { reviewerUserId: ApiId | null }

export function mapProductSku(wire: ProductSkuWire): ProductSku {
  return {
    ...wire,
    id: normalizeId(wire.id, 'product sku id'),
    priceAmount: normalizeAmount(wire.priceAmount),
    originalAmount: normalizeAmount(wire.originalAmount),
    regularPriceAmount: normalizeAmount(wire.regularPriceAmount)
  }
}

export function mapProduct(wire: ProductWire): Product {
  return {
    ...wire,
    id: normalizeId(wire.id, 'product id'),
    merchantId: normalizeId(wire.merchantId, 'product merchant id'),
    categoryId: wire.categoryId == null ? null : normalizeId(wire.categoryId, 'product category id'),
    videoUrl: wire.videoUrl ?? null,
    imageUrls: wire.imageUrls ?? [],
    attributes: wire.attributes ?? [],
    skus: wire.skus.map(mapProductSku)
  }
}

export function mapAdminProduct(wire: AdminProductWire): AdminProduct {
  return {
    ...mapProduct(wire),
    reviewerUserId: wire.reviewerUserId == null ? null : normalizeId(wire.reviewerUserId, 'product reviewer id')
  }
}
