import { computed, ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  changeProductSkuActive,
  createProduct,
  delistProduct,
  fetchMyProducts,
  removeProductSku,
  saveProductSku,
  submitProductForListing,
  updateProduct,
  type ProductListingInput,
  type ProductPage,
  type SkuInput
} from '../../features/commerce/api/merchant-product'
import type { Product, ProductStatus } from '../../features/commerce/model/product'

export interface UseMerchantProductsOptions {
  pageSize?: number
  /** 测试注入用；生产走默认 fetcher。 */
  loader?: (params: { status?: ProductStatus; page: number; size: number }) => Promise<ProductPage>
  creator?: (input: ProductListingInput) => Promise<Product>
  updater?: (productId: string, input: ProductListingInput) => Promise<Product>
  submitter?: (productId: string) => Promise<Product>
  delister?: (productId: string) => Promise<Product>
  skuSaver?: (productId: string, input: SkuInput) => Promise<Product>
  skuActivator?: (productId: string, skuId: string, active: boolean) => Promise<Product>
  skuRemover?: (productId: string, skuId: string) => Promise<Product>
}

const DEFAULT_PAGE_SIZE = 20

/**
 * 商户后台"我的商品"的页面状态。
 *
 * <p>列表加载与单件处置各有独立的 busy 标记：`pending` 只管整张表，
 * `busyId` 只锁正在处置的那一行。共用一个会让点了某件商品的上架按钮，整张表都转成加载态。</p>
 *
 * <p>所有写操作后端都返回改完的整件商品，因此就地替换那一行而不是重拉列表——
 * 重拉会让用户刚展开的规格面板收起来。唯一例外是状态变化可能让该行离开当前筛选，
 * 由调用方决定要不要 `refresh()`。</p>
 *
 * <p>失败不在这里提示——`unwrap` 已经把 ApiError 交给全局错误钩子弹 toast。
 * 这里只负责复位状态，避免按钮永远卡在加载中。</p>
 */
export function useMerchantProducts(options: UseMerchantProductsOptions = {}) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE

  const load = options.loader ?? ((params: { status?: ProductStatus; page: number; size: number }) =>
    fetchMyProducts(params, { apiBase }))
  const create = options.creator ?? ((input: ProductListingInput) => createProduct(input, { apiBase }))
  const update = options.updater ?? ((id: string, input: ProductListingInput) =>
    updateProduct(id, input, { apiBase }))
  const submit = options.submitter ?? ((id: string) => submitProductForListing(id, { apiBase }))
  const delist = options.delister ?? ((id: string) => delistProduct(id, { apiBase }))
  const saveSku = options.skuSaver ?? ((id: string, input: SkuInput) => saveProductSku(id, input, { apiBase }))
  const setSkuActive = options.skuActivator ?? ((id: string, skuId: string, active: boolean) =>
    changeProductSkuActive(id, skuId, active, { apiBase }))
  const dropSku = options.skuRemover ?? ((id: string, skuId: string) => removeProductSku(id, skuId, { apiBase }))

  const products = ref<Product[]>([])
  const status = ref<ProductStatus | null>(null)
  const page = ref(1)
  const totalPages = ref(0)
  const totalElements = ref(0)
  const pending = ref(false)
  const creating = ref(false)
  /**
   * 首屏是否已经取回过一次。
   *
   * <p>空态与骨架都要看它而不是 `pending`：SSR 阶段 `onMounted` 还没执行，
   * `pending` 仍是 false，用 pending 判会让首屏直接渲染成"这里还没有商品"——
   * 明明有商品却先告诉用户没有，比空白更糟。与 `useMerchantApplication` 同一约定。</p>
   */
  const loaded = ref(false)
  /** 正在处置的商品 id：只禁用那一行的按钮，不锁整张表。 */
  const busyId = ref<string | null>(null)

  const isEmpty = computed(() => loaded.value && products.value.length === 0)

  async function refresh() {
    pending.value = true
    try {
      const result = await load({ status: status.value ?? undefined, page: page.value, size: pageSize })
      products.value = result.content
      totalPages.value = result.totalPages
      totalElements.value = result.totalElements
      loaded.value = true
    } finally {
      pending.value = false
    }
  }

  function switchStatus(next: ProductStatus | null) {
    if (status.value === next) return
    status.value = next
    page.value = 1
    return refresh()
  }

  function changePage(next: number) {
    page.value = next
    return refresh()
  }

  async function createDraft(input: ProductListingInput): Promise<Product | null> {
    if (creating.value) return null
    creating.value = true
    try {
      const created = await create(input)
      // 新建的是草稿；只有当前正看着草稿或不筛选时它才属于这一页
      if (status.value === null || status.value === 'DRAFT') {
        products.value = [created, ...products.value]
        totalElements.value += 1
      }
      return created
    } finally {
      creating.value = false
    }
  }

  /** 把一次写操作的结果就地替换回列表，并统一管理该行的 busy 标记。 */
  async function mutate(productId: string, action: () => Promise<Product>): Promise<Product | null> {
    if (busyId.value) return null
    busyId.value = productId
    try {
      const updated = await action()
      const index = products.value.findIndex((item) => item.id === productId)
      if (index >= 0) products.value[index] = updated
      return updated
    } finally {
      busyId.value = null
    }
  }

  return {
    products,
    status,
    page,
    totalPages,
    totalElements,
    pending,
    loaded,
    creating,
    busyId,
    isEmpty,
    pageSize,
    refresh,
    switchStatus,
    changePage,
    createDraft,
    editListing: (id: string, input: ProductListingInput) => mutate(id, () => update(id, input)),
    submitForListing: (id: string) => mutate(id, () => submit(id)),
    delist: (id: string) => mutate(id, () => delist(id)),
    saveSku: (id: string, input: SkuInput) => mutate(id, () => saveSku(id, input)),
    changeSkuActive: (id: string, skuId: string, active: boolean) =>
      mutate(id, () => setSkuActive(id, skuId, active)),
    removeSku: (id: string, skuId: string) => mutate(id, () => dropSku(id, skuId))
  }
}
