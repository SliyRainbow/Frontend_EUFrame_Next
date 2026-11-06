import { effectScope, ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import { useMerchantWorkspace } from '../../app/composables/commerce/useMerchantWorkspace'
import { useMerchantOrderSummary } from '../../app/composables/commerce/useMerchantOrderSummary'
import { useMerchantAfterSaleSummary } from '../../app/composables/commerce/useMerchantAfterSaleSummary'
import type { MerchantWorkspace } from '../../app/features/commerce/model/merchant-workspace'
import type { MerchantOrderSummary } from '../../app/features/commerce/api/merchant-order'

const session = { sessionKey: ref('A') }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))
const shop = (name: string) => ({ merchantId: name, displayName: name, active: true, canFulfilOrders: true } as MerchantWorkspace)
const counts = (paid: number): MerchantOrderSummary => ({ PAID: paid, PENDING_PAYMENT: 0, SHIPPED: 0, FULFILLED: 0, CANCELLED: 0, REFUNDED: 0 })
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}
let scope: ReturnType<typeof effectScope>
let revision = 0
beforeEach(() => {
  resetNuxtImportMocks()
  session.sessionKey.value = `A-${++revision}`
  scope = effectScope()
})
afterEach(() => scope.stop())

it('starts a new account request without waiting for the old one, and old completion cannot clear new pending state', async () => {
  const old = deferred<MerchantWorkspace | null>()
  const fresh = deferred<MerchantWorkspace | null>()
  const loader = vi.fn().mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise)
  const merchant = scope.run(() => useMerchantWorkspace({ loader }))!
  const first = merchant.refresh()
  session.sessionKey.value = 'B'
  expect(merchant.workspace.value).toBeNull()
  const second = merchant.ensureLoaded()
  old.resolve(shop('old'))
  await first
  expect(merchant.workspace.value).toBeNull()
  expect(merchant.pending.value).toBe(true)
  expect(loader.mock.calls[0]![0].aborted).toBe(true)
  fresh.resolve(shop('fresh'))
  await second
  expect(merchant.workspace.value?.displayName).toBe('fresh')
})

it('reset from another consumer invalidates an outstanding save and permits a new save', async () => {
  const old = deferred<MerchantWorkspace>()
  const updater = vi.fn().mockReturnValueOnce(old.promise).mockResolvedValueOnce(shop('new'))
  const [editor, guard] = scope.run(() => [useMerchantWorkspace({ updater }), useMerchantWorkspace({ updater })])!
  const saving = editor!.saveProfile({ displayName: 'old', summary: null, logoUrl: null })
  guard!.reset()
  expect(guard!.saving.value).toBe(false)
  await guard!.saveProfile({ displayName: 'new', summary: null, logoUrl: null })
  old.resolve(shop('old'))
  expect(await saving).toBe(false)
  expect(editor!.workspace.value?.displayName).toBe('new')
})

it('a successful save supersedes a slower workspace read', async () => {
  const old = deferred<MerchantWorkspace | null>()
  const merchant = scope.run(() => useMerchantWorkspace({ loader: () => old.promise, updater: async () => shop('saved') }))!
  const loading = merchant.refresh()
  expect(await merchant.saveProfile({ displayName: 'saved', summary: null, logoUrl: null })).toBe(true)
  old.resolve(shop('outdated read'))
  await loading
  expect(merchant.workspace.value?.displayName).toBe('saved')
  expect(merchant.loaded.value).toBe(true)
  expect(merchant.saving.value).toBe(false)
})

it('a consumer leaving does not abandon a shared read awaited by another consumer', async () => {
  const old = deferred<MerchantWorkspace | null>()
  const loader = vi.fn(() => old.promise)
  const pageScope = effectScope()
  const page = pageScope.run(() => useMerchantWorkspace({ loader }))!
  const layout = scope.run(() => useMerchantWorkspace({ loader }))!
  const first = page.refresh()
  const second = layout.ensureLoaded()
  pageScope.stop()
  old.resolve(shop('shared'))
  await Promise.all([first, second])
  expect(loader).toHaveBeenCalledOnce()
  expect(layout.workspace.value?.displayName).toBe('shared')
})

it('disposal releases the shared save flag and discards its result', async () => {
  const old = deferred<MerchantWorkspace>()
  const pageScope = effectScope()
  const page = pageScope.run(() => useMerchantWorkspace({ updater: () => old.promise }))!
  const layout = scope.run(() => useMerchantWorkspace())!
  const saving = page.saveProfile({ displayName: 'late', summary: null, logoUrl: null })
  pageScope.stop()
  expect(layout.saving.value).toBe(false)
  old.resolve(shop('late'))
  expect(await saving).toBe(false)
  expect(layout.workspace.value).toBeNull()
})

it('clears order and after-sale counts synchronously and ignores old count responses', async () => {
  const oldOrders = deferred<MerchantOrderSummary>()
  const oldAftersales = deferred<number>()
  const [orders, aftersales] = scope.run(() => [
    useMerchantOrderSummary({ loader: () => oldOrders.promise }),
    useMerchantAfterSaleSummary({ counter: () => oldAftersales.promise })
  ] as const)!
  const loading = Promise.all([orders.refresh(), aftersales.refresh()])
  session.sessionKey.value = 'B'
  oldOrders.resolve(counts(99))
  oldAftersales.resolve(50)
  await loading
  expect(orders.pendingShipment.value).toBe(0)
  expect(aftersales.total.value).toBe(0)
  expect(orders.loaded.value).toBe(false)
  expect(aftersales.loaded.value).toBe(false)
})

it('retains current-account data after a transient failure and retries on demand', async () => {
  const loader = vi.fn().mockResolvedValueOnce(shop('existing')).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(shop('recovered'))
  const merchant = scope.run(() => useMerchantWorkspace({ loader }))!
  await merchant.refresh()
  await merchant.refresh()
  expect(merchant.workspace.value?.displayName).toBe('existing')
  expect(merchant.loaded.value).toBe(false)
  await merchant.ensureLoaded()
  expect(merchant.workspace.value?.displayName).toBe('recovered')
})
