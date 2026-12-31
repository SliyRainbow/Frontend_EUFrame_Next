import { computed, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  changeProductSkuActive, createProduct, deleteMyProduct, delistProduct, fetchMyProducts, removeProductSku,
  saveProductSku, submitProductForListing, updateProduct,
  type ProductListingInput, type ProductPage, type SkuInput
} from '../../features/commerce/api/merchantProduct'
import type { Product, ProductStatus } from '../../features/commerce/model/product'
import { ApiError } from '../../services/http'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'

export interface UseMerchantProductsOptions {
  pageSize?: number
  loader?: (params: { status?: ProductStatus, page: number, size: number }, signal?: AbortSignal) => Promise<ProductPage>
  creator?: (input: ProductListingInput, signal?: AbortSignal) => Promise<Product>
  updater?: (productId: string, input: ProductListingInput, signal?: AbortSignal) => Promise<Product>
  submitter?: (productId: string, signal?: AbortSignal) => Promise<Product>
  delister?: (productId: string, signal?: AbortSignal) => Promise<Product>
  deleter?: (productId: string, signal?: AbortSignal) => Promise<void>
  skuSaver?: (productId: string, input: SkuInput, signal?: AbortSignal) => Promise<Product>
  skuActivator?: (productId: string, skuId: string, active: boolean, signal?: AbortSignal) => Promise<Product>
  skuRemover?: (productId: string, skuId: string, signal?: AbortSignal) => Promise<Product>
}

/** Private product list; writes retain row position and use the server's listing decision. */
export function useMerchantProducts(options: UseMerchantProductsOptions = {}) {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { sessionKey, isAuthenticated } = useAuthSession()
  const pageSize = options.pageSize ?? 20
  const requestOptions = (signal?: AbortSignal) => ({ apiBase, signal })
  const load: NonNullable<UseMerchantProductsOptions['loader']> = options.loader
    ?? ((params, signal) => fetchMyProducts(params, requestOptions(signal)))
  const create: NonNullable<UseMerchantProductsOptions['creator']> = options.creator
    ?? ((input, signal) => createProduct(input, requestOptions(signal)))
  const update: NonNullable<UseMerchantProductsOptions['updater']> = options.updater
    ?? ((id, input, signal) => updateProduct(id, input, requestOptions(signal)))
  const submit: NonNullable<UseMerchantProductsOptions['submitter']> = options.submitter
    ?? ((id, signal) => submitProductForListing(id, requestOptions(signal)))
  const delist: NonNullable<UseMerchantProductsOptions['delister']> = options.delister
    ?? ((id, signal) => delistProduct(id, requestOptions(signal)))
  const removeProduct: NonNullable<UseMerchantProductsOptions['deleter']> = options.deleter
    ?? ((id, signal) => deleteMyProduct(id, requestOptions(signal)))
  const saveSku: NonNullable<UseMerchantProductsOptions['skuSaver']> = options.skuSaver
    ?? ((id, input, signal) => saveProductSku(id, input, requestOptions(signal)))
  const setSkuActive: NonNullable<UseMerchantProductsOptions['skuActivator']> = options.skuActivator
    ?? ((id, skuId, active, signal) => changeProductSkuActive(id, skuId, active, requestOptions(signal)))
  const dropSku: NonNullable<UseMerchantProductsOptions['skuRemover']> = options.skuRemover
    ?? ((id, skuId, signal) => removeProductSku(id, skuId, requestOptions(signal)))

  const products = ref<Product[]>([])
  const status = ref<ProductStatus | null>(null)
  const page = ref(1)
  const totalPages = ref(0)
  const totalElements = ref(0)
  const pending = ref(false)
  const creating = ref(false)
  const loaded = ref(false)
  const loadFailed = ref(false)
  const busyId = ref<string | null>(null)
  const identity = computed(() => JSON.stringify([sessionKey.value, status.value, page.value]))
  const reads = useRequestScope(identity)
  const writes = useRequestScope(identity)
  const isEmpty = computed(() => loaded.value && !loadFailed.value && products.value.length === 0)

  watch(identity, () => {
    products.value = []
    totalPages.value = 0
    totalElements.value = 0
    pending.value = loaded.value = loadFailed.value = creating.value = false
    busyId.value = null
  }, { flush: 'sync' })
  watch(sessionKey, () => { if (isAuthenticated.value) void refresh() })

  async function refresh(): Promise<void> {
    const request = reads.begin(true)
    if (!request.current()) return
    pending.value = true
    loadFailed.value = false
    try {
      const result = await load({ status: status.value ?? undefined, page: page.value, size: pageSize }, request.signal)
      if (!request.current()) return
      products.value = result.content
      totalPages.value = result.totalPages
      totalElements.value = result.totalElements
      loaded.value = true
    } catch (failure) {
      if (request.current()) loadFailed.value = true
      else if (failure instanceof ApiError) failure.silent = true
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  function switchStatus(next: ProductStatus | null) {
    if (status.value === next) return
    status.value = next
    page.value = 1
    return refresh()
  }

  function changePage(next: number) {
    if (next < 1) return
    page.value = next
    return refresh()
  }

  // A read started before a write may contain obsolete stock/status. Cancel it and, only if
  // one was in flight, reload after the write. Ordinary row edits still cost a single request.
  function invalidateOlderRead() {
    const wasPending = pending.value
    reads.invalidate()
    pending.value = false
    if (wasPending) void refresh()
  }

  async function write(action: (signal: AbortSignal) => Promise<Product>, commit: (value: Product) => void,
    settle: () => void): Promise<Product | null> {
    const request = writes.begin()
    try {
      if (!request.current()) return null
      const result = await action(request.signal)
      if (!request.current()) return null
      invalidateOlderRead()
      commit(result)
      return result
    } catch (failure) {
      if (!request.current()) {
        if (failure instanceof ApiError) failure.silent = true
        return null
      }
      throw failure
    } finally {
      if (request.current()) settle()
      request.finish()
    }
  }

  async function createDraft(input: ProductListingInput): Promise<Product | null> {
    if (creating.value) return null
    creating.value = true
    return write(signal => create(input, signal), (created) => {
      if (status.value === null || status.value === 'DRAFT') {
        products.value = [created, ...products.value].slice(0, pageSize)
        totalElements.value += 1
        totalPages.value = Math.ceil(totalElements.value / pageSize)
      }
    }, () => { creating.value = false })
  }

  async function mutate(productId: string, action: (signal: AbortSignal) => Promise<Product>): Promise<Product | null> {
    if (busyId.value) return null
    busyId.value = productId
    return write(action, (updated) => {
      const index = products.value.findIndex(item => item.id === productId)
      if (index >= 0) products.value[index] = updated
    }, () => { busyId.value = null })
  }

  async function deleteProduct(productId: string): Promise<boolean> {
    if (busyId.value) return false
    busyId.value = productId
    const request = writes.begin()
    try {
      if (!request.current()) return false
      await removeProduct(productId, request.signal)
      if (!request.current()) return false
      invalidateOlderRead()
      const existed = products.value.some(item => item.id === productId)
      products.value = products.value.filter(item => item.id !== productId)
      if (existed && totalElements.value > 0) {
        totalElements.value -= 1
        totalPages.value = Math.max(0, Math.ceil(totalElements.value / pageSize))
      }
      if (products.value.length === 0 && page.value > 1) {
        page.value -= 1
        void refresh()
      } else if (products.value.length === 0 && totalElements.value > 0) {
        void refresh()
      }
      return true
    } catch (failure) {
      if (!request.current()) {
        if (failure instanceof ApiError) failure.silent = true
        return false
      }
      throw failure
    } finally {
      if (request.current()) busyId.value = null
      request.finish()
    }
  }

  return {
    products, status, page, totalPages, totalElements, pending, loaded, loadFailed, creating, busyId, isEmpty, pageSize,
    refresh, switchStatus, changePage, createDraft, deleteProduct,
    editListing: (id: string, input: ProductListingInput) => mutate(id, signal => update(id, input, signal)),
    submitForListing: (id: string) => mutate(id, signal => submit(id, signal)),
    delist: (id: string) => mutate(id, signal => delist(id, signal)),
    saveSku: (id: string, input: SkuInput) => mutate(id, signal => saveSku(id, input, signal)),
    changeSkuActive: (id: string, skuId: string, active: boolean) => mutate(id, signal => setSkuActive(id, skuId, active, signal)),
    removeSku: (id: string, skuId: string) => mutate(id, signal => dropSku(id, skuId, signal))
  }
}
