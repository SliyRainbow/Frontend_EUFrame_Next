/**
 * 商户后台"我的商品"的页面状态机。
 *
 * 重点不是「能不能调通接口」（那是 api 层的事），而是界面据以渲染的判断：
 * 写操作后列表是不是就地更新、单行忙碌标记会不会锁住整张表、失败后按钮能不能恢复、
 * 以及**前端有没有自作聪明去预判上架结果**——那个判断只属于后端。
 */
import { useMerchantProducts } from '../../app/composables/commerce/useMerchantProducts'
import type { ProductPage } from '../../app/features/commerce/api/merchantProduct'
import type { Product, ProductSku } from '../../app/features/commerce/model/product'
import { effectScope } from 'vue'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'

function sku(overrides: Partial<ProductSku> = {}): ProductSku {
  return {
    regularPriceAmount: '39.90', regularPricePoints: null, id: '10',
    skuCode: 'AC-001',
    displayName: '标准款',
    imageUrl: null,
    priceAmount: '39.90',
    pricePoints: null,
    originalAmount: null,
    stockQuantity: 100,
    position: 0,
    active: true,
    acceptsMoney: true,
    acceptsPoints: false,
    ...overrides
  }
}

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: '1',
    merchantId: '11',
    categoryId: null,
    title: '亚克力立牌',
    subtitle: null,
    description: null,
    coverUrl: null,
    videoUrl: null,
    imageUrls: [],
    attributes: [],
    status: 'DRAFT',
    reviewNote: null,
    reviewedAt: null,
    listedAt: null,
    skus: [sku()],
    ...overrides
  }
}

function page(content: Product[]): ProductPage {
  return { content, totalElements: content.length, totalPages: 1, number: 0, size: 20 }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

describe('useMerchantProducts', () => {
  it('keeps the latest filter when list responses arrive out of order', async () => {
    const scope = effectScope()
    const first = deferred<ProductPage>()
    const second = deferred<ProductPage>()
    const state = scope.run(() => useMerchantProducts({
      loader: ({ status }) => status === 'LISTED' ? second.promise : first.promise
    }))!
    try {
      const initial = state.refresh()
      const filtered = state.switchStatus('LISTED')
      second.resolve(page([product({ id: '2', status: 'LISTED' })]))
      await filtered
      first.resolve(page([product({ id: '1', status: 'DRAFT' })]))
      await initial
      expect(state.products.value.map(item => item.id)).toEqual(['2'])
      expect(state.pending.value).toBe(false)
    } finally { scope.stop() }
  })

  it('clears private data and discards a completed write after the session changes', async () => {
    const scope = effectScope()
    const delayed = deferred<Product>()
    const state = scope.run(() => useMerchantProducts({
      loader: async () => page([product()]),
      updater: () => delayed.promise
    }))!
    try {
      await state.refresh()
      const saving = state.editListing('1', { title: 'Old account', categoryId: null, imageUrls: [], attributes: [] })
      useAuthSession().invalidateSession()
      expect(state.products.value).toEqual([])
      delayed.resolve(product({ title: 'Old account' }))
      expect(await saving).toBeNull()
      expect(state.products.value).toEqual([])
      expect(state.busyId.value).toBeNull()
    } finally { scope.stop() }
  })

  it('does not let a pre-mutation refresh restore stale stock or listing data', async () => {
    const scope = effectScope()
    const delayed = deferred<ProductPage>()
    let loads = 0
    const updated = product({ title: 'Updated' })
    const state = scope.run(() => useMerchantProducts({
      loader: () => ++loads === 2 ? delayed.promise : Promise.resolve(page([loads === 1 ? product() : updated])),
      updater: async () => updated
    }))!
    try {
      await state.refresh()
      const refreshing = state.refresh()
      await state.editListing('1', { title: 'Updated', categoryId: null, imageUrls: [], attributes: [] })
      delayed.resolve(page([product()]))
      await refreshing
      expect(state.products.value[0]?.title).toBe('Updated')
      expect(state.pending.value).toBe(false)
    } finally { scope.stop() }
  })

  it('settles failed loads so a caller can retry without an unhandled rejection', async () => {
    const scope = effectScope()
    let fail = true
    const state = scope.run(() => useMerchantProducts({ loader: async () => {
      if (fail) throw new Error('offline')
      return page([product()])
    } }))!
    try {
      await state.refresh()
      expect(state.loadFailed.value).toBe(true)
      expect(state.isEmpty.value).toBe(false)
      fail = false
      await state.refresh()
      expect(state.loadFailed.value).toBe(false)
      expect(state.products.value).toHaveLength(1)
    } finally { scope.stop() }
  })

  it('reports emptiness only after the first load settles', async () => {
    const state = useMerchantProducts({ loader: async () => page([]) })

    // SSR 阶段 onMounted 未执行、pending 仍是 false；此时不能说"没有商品"，
    // 否则明明有商品的商户首屏会先看到一句"这里还没有商品"
    expect(state.loaded.value).toBe(false)
    expect(state.isEmpty.value).toBe(false)

    await state.refresh()

    expect(state.pending.value).toBe(false)
    expect(state.loaded.value).toBe(true)
    expect(state.isEmpty.value).toBe(true)
    expect(state.totalElements.value).toBe(0)
  })

  it('passes the active status filter through and resets to the first page', async () => {
    const seen: (string | undefined)[] = []
    const pages: number[] = []
    const state = useMerchantProducts({
      loader: async (params) => {
        seen.push(params.status)
        pages.push(params.page)
        return page([product()])
      }
    })

    await state.refresh()
    await state.changePage(3)
    await state.switchStatus('LISTED')

    expect(seen).toEqual([undefined, undefined, 'LISTED'])
    // 换筛选后必须回到第 1 页：留在第 3 页很可能直接落到空白页
    expect(pages).toEqual([1, 3, 1])
  })

  it('does not reload when the status filter is set to what it already is', async () => {
    let calls = 0
    const state = useMerchantProducts({ loader: async () => { calls += 1; return page([]) } })

    await state.refresh()
    await state.switchStatus(null)

    expect(calls).toBe(1)
  })

  it('replaces the edited row in place rather than refetching the whole list', async () => {
    let loads = 0
    const state = useMerchantProducts({
      loader: async () => { loads += 1; return page([product(), product({ id: '2', title: '徽章' })]) },
      updater: async (id) => product({ id, title: '改过的标题' })
    })
    await state.refresh()

    await state.editListing('1', { title: '改过的标题', categoryId: null, imageUrls: [], attributes: [] })

    // 重拉会让用户刚展开的规格面板收起来，所以就地替换
    expect(loads).toBe(1)
    expect(state.products.value[0]?.title).toBe('改过的标题')
    expect(state.products.value[1]?.title).toBe('徽章')
  })

  it('shows whatever status the server decided instead of predicting it', async () => {
    // 开关开着时后端会给 IN_REVIEW，关着时给 LISTED；前端两种都只是照搬
    for (const status of ['IN_REVIEW', 'LISTED'] as const) {
      const state = useMerchantProducts({
        loader: async () => page([product()]),
        submitter: async (id) => product({ id, status })
      })
      await state.refresh()

      await state.submitForListing('1')

      expect(state.products.value[0]?.status).toBe(status)
    }
  })

  it('locks only the row being acted on, not the whole table', async () => {
    const gate = deferred<Product>()
    const state = useMerchantProducts({
      loader: async () => page([product(), product({ id: '2' })]),
      delister: async () => gate.promise
    })
    await state.refresh()

    const pending = state.delist('1')
    expect(state.busyId.value).toBe('1')
    // 整张表不该转成加载态
    expect(state.pending.value).toBe(false)

    gate.resolve(product({ status: 'DELISTED' }))
    await pending
    expect(state.busyId.value).toBeNull()
  })

  it('refuses a second write while one is in flight', async () => {
    const gate = deferred<Product>()
    let submits = 0
    const state = useMerchantProducts({
      loader: async () => page([product()]),
      submitter: async () => { submits += 1; return gate.promise }
    })
    await state.refresh()

    const first = state.submitForListing('1')
    const second = await state.submitForListing('1')

    expect(second).toBeNull()
    expect(submits).toBe(1)
    gate.resolve(product({ status: 'LISTED' }))
    await first
  })

  it('clears the busy flag when a write fails so the button recovers', async () => {
    const state = useMerchantProducts({
      loader: async () => page([product()]),
      delister: async () => { throw new Error('boom') }
    })
    await state.refresh()

    await expect(state.delist('1')).rejects.toThrow('boom')

    // 失败提示由全局错误钩子负责；这里只要保证按钮不会永远卡在加载中
    expect(state.busyId.value).toBeNull()
  })

  it('prepends a new draft only when the current filter would contain it', async () => {
    const state = useMerchantProducts({
      loader: async () => page([product({ id: '9', status: 'LISTED' })]),
      creator: async () => product({ id: '99', title: '新建的' })
    })
    await state.refresh()
    await state.switchStatus('LISTED')

    await state.createDraft({ title: '新建的', categoryId: null, imageUrls: [], attributes: [] })

    // 正看着「在售」时新建的草稿不属于这一页，硬插进去会显示一条不符合筛选的行
    expect(state.products.value.map((item) => item.id)).toEqual(['9'])

    await state.switchStatus('DRAFT')
    await state.createDraft({ title: '新建的', categoryId: null, imageUrls: [], attributes: [] })
    expect(state.products.value[0]?.id).toBe('99')
  })

  it('keeps the creating flag separate from per-row busy state', async () => {
    const gate = deferred<Product>()
    const state = useMerchantProducts({
      loader: async () => page([product()]),
      creator: async () => gate.promise
    })
    await state.refresh()

    const pending = state.createDraft({ title: '新建的', categoryId: null, imageUrls: [], attributes: [] })
    expect(state.creating.value).toBe(true)
    // 新建不属于任何一行，不该占用行级锁把列表上的按钮全禁掉
    expect(state.busyId.value).toBeNull()

    gate.resolve(product({ id: '99' }))
    await pending
    expect(state.creating.value).toBe(false)
  })
})
