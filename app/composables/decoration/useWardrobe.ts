/**
 * 我的衣柜：拥有哪些装扮、穿上与卸下。
 *
 * 穿戴之后后端返回自己的新样子，就地换进当前用户的资料：头像框、头衔立刻生效，
 * 不必整份重拉资料。衣柜列表里的「穿戴中」同步改，不再请求一次。
 */
import { computed, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { equipDecoration, fetchWardrobe, unequipDecoration } from '../../features/decoration/api/decoration'
import type { Appearance, DecorationKind, WardrobeItem } from '../../features/decoration/model/decoration'
import { useAuthSession } from '../auth/useAuthSession'
import { useCurrentUserProfile } from '../user/useCurrentUserProfile'
import { useRequestScope } from '../ui/useRequestScope'
import { ApiError } from '../../services/http'

export function useWardrobe() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { isAuthenticated, sessionKey } = useAuthSession()
  const currentProfile = useCurrentUserProfile()
  const reads = useRequestScope(sessionKey)
  const writes = useRequestScope(sessionKey)

  const items = ref<WardrobeItem[]>([])
  const loaded = ref(false)
  const pending = ref(false)
  const failed = ref(false)
  const error = ref<unknown>(null)
  /** 正在穿戴、卸下的那一件（卸下时是那一种）：只禁用它的按钮。 */
  const busyKey = ref<string | null>(null)

  watch(sessionKey, () => {
    items.value = []
    loaded.value = pending.value = failed.value = false
    error.value = null
    busyKey.value = null
  }, { flush: 'sync' })
  watch(sessionKey, () => { if (isAuthenticated.value) void load() })

  async function load() {
    if (pending.value) return
    const request = reads.begin(true)
    if (!isAuthenticated.value) {
      items.value = []
      loaded.value = true
      failed.value = false
      error.value = null
      request.finish()
      return
    }
    pending.value = true
    try {
      const result = await fetchWardrobe({ apiBase, signal: request.signal })
      if (!request.current()) return
      items.value = result
      loaded.value = true
      failed.value = false
      error.value = null
    } catch (caught) {
      if (request.current()) {
        failed.value = true
        error.value = caught
      } else if (caught instanceof ApiError) {
        caught.silent = true
      }
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  /** 后端说现在穿着什么，衣柜里的「穿戴中」就跟着改。 */
  function apply(appearance: Appearance) {
    const worn = new Set([appearance.avatarFrame?.itemId, appearance.title?.itemId])
    items.value = items.value.map((entry) => {
      // 过期的仍占着槽位（续费后恢复显示），后端的样子里没有它，不能据此把它记成卸下
      if (!entry.active) return entry
      return { ...entry, equipped: worn.has(entry.item.id) }
    })
    currentProfile.setDecorations(appearance)
  }

  async function run(key: string, action: (signal: AbortSignal) => Promise<Appearance>): Promise<boolean> {
    if (busyKey.value) return false
    const request = writes.begin()
    if (!request.current()) return false
    busyKey.value = key
    try {
      const appearance = await action(request.signal)
      if (!request.current()) return false
      reads.invalidate()
      apply(appearance)
      return true
    } catch (error) {
      // 全局错误钩子已提示（已过期、已不拥有……）
      if (!request.current() && error instanceof ApiError) error.silent = true
      return false
    } finally {
      if (request.current()) busyKey.value = null
      request.finish()
    }
  }

  function equip(entry: WardrobeItem) {
    return run(entry.item.id, signal => equipDecoration(entry.item.id, { apiBase, signal }))
  }

  function unequip(kind: DecorationKind) {
    return run(kind, signal => unequipDecoration(kind, { apiBase, signal }))
  }

  return {
    items,
    loaded,
    pending,
    failed,
    error,
    busyKey: computed(() => busyKey.value),
    load,
    equip,
    unequip
  }
}
