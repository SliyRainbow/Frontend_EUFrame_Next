import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import StorefrontCatalog from '../../../app/components/commerce/StorefrontCatalog.vue'
import type { Fetcher, FetchOptions } from '../../../app/services/http'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    StorefrontDiscovery: true
  }
}

describe('StorefrontCatalog sort query forwarding', () => {
  const originalFetch = (globalThis as { $fetch?: Fetcher }).$fetch

  beforeEach(() => {
    resetNuxtImportMocks()
  })

  afterEach(() => {
    if (originalFetch === undefined) {
      delete (globalThis as { $fetch?: Fetcher }).$fetch
    } else {
      ;(globalThis as { $fetch?: Fetcher }).$fetch = originalFetch
    }
  })

  function installMockFetcher() {
    const productCalls: Array<FetchOptions | undefined> = []
    const mockFetch = vi.fn(async (url: string, options?: FetchOptions) => {
      if (url === '/api/v1/commerce/storefront/products') {
        productCalls.push(options)
        return { data: { content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 } }
      }
      if (url === '/api/v1/commerce/storefront/categories') {
        return { data: [] }
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    ;(globalThis as { $fetch?: Fetcher }).$fetch = mockFetch as unknown as Fetcher
    return { mockFetch, productCalls }
  }

  it.each<{ mode: string; props: { merchantId?: string }; expectedMerchantId?: string }>([
    { mode: 'mall', props: {}, expectedMerchantId: undefined },
    { mode: 'shopfront', props: { merchantId: '42' }, expectedMerchantId: '42' }
  ])('passes exact sales_desc and rating_desc sort params to the storefront products endpoint in $mode mode', async ({ props, expectedMerchantId }) => {
    const { productCalls } = installMockFetcher()
    const router = useRouter()
    vi.mocked(router.replace).mockImplementation((location: unknown) => {
      const nextQuery = (location as { query?: Record<string, string> }).query ?? {}
      setMockRoute({ query: nextQuery })
      return Promise.resolve()
    })

    const wrapper = mount(StorefrontCatalog, { props, global })
    await flushPromises()
    expect(productCalls.at(-1)?.query).toMatchObject({
      ...(expectedMerchantId ? { merchantId: expectedMerchantId } : {}),
      sort: 'latest'
    })

    await wrapper.get('[data-testid="market-sort-sales"]').trigger('click')
    await flushPromises()
    expect(productCalls.at(-1)?.query).toMatchObject({
      ...(expectedMerchantId ? { merchantId: expectedMerchantId } : {}),
      sort: 'sales_desc'
    })

    await wrapper.get('[data-testid="market-sort-rating"]').trigger('click')
    await flushPromises()
    expect(productCalls.at(-1)?.query).toMatchObject({
      ...(expectedMerchantId ? { merchantId: expectedMerchantId } : {}),
      sort: 'rating_desc'
    })
  })
})
