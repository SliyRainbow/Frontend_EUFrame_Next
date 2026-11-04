import { computed, ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  changeCartItemQuantity,
  fetchCart,
  removeCartItems
} from '../../features/commerce/api/cart'
import { cartLineAmount, cartLinePoints, groupCartByMerchant, type CartItem } from '../../features/commerce/model/cart'
import { sumAmounts } from '../../utils/amount'

export interface UseCartOptions {
  /** 测试注入用；生产走默认 fetcher。 */
  loader?: () => Promise<CartItem[]>
  quantityChanger?: (itemId: string, quantity: number) => Promise<CartItem>
  remover?: (itemIds: string[]) => Promise<void>
}

/**
 * 购物车页的页面状态。
 *
 * <p>选中哪些条目是<strong>前端本地状态</strong>：勾选不进购物车接口，
 * 只在「去结算」时把选中的 itemId 集合带去结算页。这样刷新页面回到未选，
 * 与淘宝一致；也避免每次点勾选框都打一次网络请求。</p>
 *
 * <p>失效条目（available=false）不可勾选、不计入合计——它们买不了，
 * 选了也只会被后端拒绝，不如从源头不让选。</p>
 *
 * <p>失败不在这里提示——`unwrap` 已经把 ApiError 交给全局错误钩子弹 toast；
 * 这里只负责复位忙碌标记。</p>
 */
export function useCart(options: UseCartOptions = {}) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const load = options.loader ?? (() => fetchCart({ apiBase }))
  const changeQuantityRemote = options.quantityChanger
    ?? ((itemId: string, quantity: number) => changeCartItemQuantity(itemId, quantity, { apiBase }))
  const removeRemote = options.remover ?? ((itemIds: string[]) => removeCartItems(itemIds, { apiBase }))

  const items = ref<CartItem[]>([])
  const pending = ref(false)
  const loaded = ref(false)
  /** 首屏加载失败：页面要画错误态而不是永远卡在骨架屏。 */
  const failed = ref(false)
  /** 行级忙碌：改数量时只锁那一行的步进器，不锁整个购物车。 */
  const busyId = ref<string | null>(null)
  const selectedIds = ref<ReadonlySet<string>>(new Set())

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
  const canCheckout = computed(() => selectedItems.value.length > 0)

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
    pending.value = true
    failed.value = false
    try {
      const list = await load()
      items.value = list
      loaded.value = true
      // 重载后清掉已消失或已失效的选中项：留着它们会把结算带上一个后端必然拒绝的 id
      const selectable = new Set(list.filter((item) => item.available).map((item) => item.itemId))
      selectedIds.value = new Set([...selectedIds.value].filter((id) => selectable.has(id)))
    } catch {
      // toast 已经由 unwrap 交给全局错误钩子弹过了，这里只把页面切到错误态
      failed.value = true
    } finally {
      pending.value = false
    }
  }

  /** 改数量：成功后用返回的条目就地替换，不重拉整个购物车（勾选状态因此不受影响）。 */
  async function changeQuantity(item: CartItem, quantity: number) {
    if (busyId.value || quantity < 1) return
    busyId.value = item.itemId
    try {
      const updated = await changeQuantityRemote(item.itemId, quantity)
      items.value = items.value.map((candidate) => (candidate.itemId === item.itemId ? updated : candidate))
    } finally {
      busyId.value = null
    }
  }

  /** 删除条目：本地移除并同步清掉选中态。 */
  async function remove(itemIds: string[]) {
    if (!itemIds.length || busyId.value) return
    busyId.value = itemIds[0] ?? null
    try {
      await removeRemote(itemIds)
      const removed = new Set(itemIds)
      items.value = items.value.filter((item) => !removed.has(item.itemId))
      selectedIds.value = new Set([...selectedIds.value].filter((id) => !removed.has(id)))
    } finally {
      busyId.value = null
    }
  }

  return {
    items,
    pending,
    loaded,
    failed,
    isEmpty,
    busyId,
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
