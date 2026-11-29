import { computed, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope, type ScopedRequest } from '../ui/useRequestScope'
import {
  changeCartItemQuantity,
  fetchCart,
  removeCartItems
} from '../../features/commerce/api/cart'
import { cartLineAmount, cartLinePoints, groupCartByMerchant, type CartItem } from '../../features/commerce/model/cart'
import { sumAmounts } from '../../utils/amount'

export interface UseCartOptions {
  /** 测试注入用；生产走默认 fetcher。 */
  loader?: (signal: AbortSignal) => Promise<CartItem[]>
  quantityChanger?: (itemId: string, quantity: number, signal: AbortSignal) => Promise<CartItem>
  remover?: (itemIds: string[], signal: AbortSignal) => Promise<void>
}

/**
 * 购物车加载、条目操作及本地选择状态。
 *
 * 不可用条目不参与选择和合计，结算时传递所选有效条目的标识。
 */
export function useCart(options: UseCartOptions = {}) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const { sessionKey } = useAuthSession()
  const requests = useRequestScope(sessionKey)
  const load = options.loader ?? (signal => fetchCart({ apiBase, signal }))
  const changeQuantityRemote = options.quantityChanger
    ?? ((itemId, quantity, signal) => changeCartItemQuantity(itemId, quantity, { apiBase, signal }))
  const removeRemote = options.remover ?? ((itemIds, signal) => removeCartItems(itemIds, { apiBase, signal }))

  const items = ref<CartItem[]>([])
  const pending = ref(false)
  const loaded = ref(false)
  /** 首屏加载失败：页面要画错误态而不是永远卡在骨架屏。 */
  const failed = ref(false)
  const busyIds = ref(new Set<string>())
  const selectedIds = ref<ReadonlySet<string>>(new Set())

  watch(sessionKey, () => {
    items.value = []
    selectedIds.value = new Set()
    busyIds.value.clear()
    loaded.value = pending.value = failed.value = false
  }, { flush: 'sync' })

  const groups = computed(() => groupCartByMerchant(items.value))
  const isEmpty = computed(() => loaded.value && items.value.length === 0)

  /** 只有可售条目参与勾选与合计。 */
  const selectableItems = computed(() => items.value.filter((item) => item.available))
  const selectedItems = computed(() =>
    selectableItems.value.filter((item) => selectedIds.value.has(item.itemId)))
  const selectedCount = computed(() =>
    selectedItems.value.reduce((total, item) => total + item.quantity, 0))
  const totalAmount = computed(() => sumAmounts(selectedItems.value.map(cartLineAmount)))
  const totalPoints = computed(() =>
    selectedItems.value.reduce((total, item) => total + (cartLinePoints(item) ?? 0), 0))
  const allSelected = computed(() =>
    selectableItems.value.length > 0
    && selectableItems.value.every((item) => selectedIds.value.has(item.itemId)))
  const canCheckout = computed(() => !pending.value && selectedItems.value.length > 0
    && selectedItems.value.every(item => !busyIds.value.has(item.itemId)))

  function isSelected(item: CartItem): boolean {
    return selectedIds.value.has(item.itemId)
  }

  function toggle(item: CartItem) {
    if (!item.available) return
    const next = new Set(selectedIds.value)
    if (next.has(item.itemId)) next.delete(item.itemId)
    else next.add(item.itemId)
    selectedIds.value = next
  }

  function toggleAll() {
    selectedIds.value = allSelected.value
      ? new Set()
      : new Set(selectableItems.value.map((item) => item.itemId))
  }

  async function refresh() {
    if (pending.value || busyIds.value.size) return
    const request = requests.begin()
    pending.value = true
    failed.value = false
    try {
      const list = await load(request.signal)
      if (!request.current()) return
      items.value = list
      loaded.value = true
      // 重载后清掉已消失或已失效的选中项：留着它们会把结算带上一个后端必然拒绝的 id
      const selectable = new Set(list.filter((item) => item.available).map((item) => item.itemId))
      selectedIds.value = new Set([...selectedIds.value].filter((id) => selectable.has(id)))
    } catch {
      if (request.current()) failed.value = true
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  async function mutate(itemIds: string[], operation: (request: ScopedRequest) => Promise<void>) {
    if (pending.value || !itemIds.length || itemIds.some(id => busyIds.value.has(id))) return
    const request = requests.begin()
    itemIds.forEach(id => busyIds.value.add(id))
    try {
      await operation(request)
    } catch {
      // 请求层展示错误，保留购物车条目供用户重试。
    } finally {
      if (request.current()) itemIds.forEach(id => busyIds.value.delete(id))
      request.finish()
    }
  }

  async function changeQuantity(item: CartItem, quantity: number) {
    if (quantity < 1) return
    await mutate([item.itemId], async request => {
      const updated = await changeQuantityRemote(item.itemId, quantity, request.signal)
      if (!request.current()) return
      items.value = items.value.map(candidate => candidate.itemId === item.itemId ? updated : candidate)
      if (!updated.available) selectedIds.value = new Set([...selectedIds.value].filter(id => id !== item.itemId))
    })
  }

  async function remove(itemIds: string[]) {
    await mutate(itemIds, async request => {
      await removeRemote(itemIds, request.signal)
      if (!request.current()) return
      const removed = new Set(itemIds)
      items.value = items.value.filter((item) => !removed.has(item.itemId))
      selectedIds.value = new Set([...selectedIds.value].filter((id) => !removed.has(id)))
    })
  }

  return {
    items,
    pending,
    loaded,
    failed,
    isEmpty,
    busyIds,
    groups,
    selectedIds,
    selectedItems,
    selectedCount,
    totalAmount,
    totalPoints,
    allSelected,
    canCheckout,
    isSelected,
    toggle,
    toggleAll,
    refresh,
    changeQuantity,
    remove
  }
}
