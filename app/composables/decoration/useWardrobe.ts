/**
 * 我的衣柜：拥有哪些装扮、穿上与卸下。
 *
 * 穿戴之后后端返回自己的新样子，就地换进当前用户的资料：头像框、头衔立刻生效，
 * 不必整份重拉资料。衣柜列表里的「穿戴中」同步改，不再请求一次。
 */
import { computed, ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import { equipDecoration, fetchWardrobe, unequipDecoration } from '../../features/decoration/api/decoration'
import type { Appearance, DecorationKind, WardrobeItem } from '../../features/decoration/model/decoration'
import { useAuthSession } from '../auth/useAuthSession'
import { useCurrentUserProfile } from '../user/useCurrentUserProfile'

export function useWardrobe() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { isAuthenticated } = useAuthSession()
  const currentProfile = useCurrentUserProfile()

  const items = ref<WardrobeItem[]>([])
  const loaded = ref(false)
  const failed = ref(false)
  /** 正在穿戴、卸下的那一件（卸下时是那一种）：只禁用它的按钮。 */
  const busyKey = ref<string | null>(null)

  async function load() {
    if (!isAuthenticated.value) {
      items.value = []
      loaded.value = true
      return
    }
    failed.value = false
    try {
      items.value = await fetchWardrobe({ apiBase })
      loaded.value = true
    } catch {
      failed.value = true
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

  async function run(key: string, action: () => Promise<Appearance>): Promise<boolean> {
    if (busyKey.value) return false
    busyKey.value = key
    try {
      apply(await action())
      return true
    } catch {
      // 全局错误钩子已提示（已过期、已不拥有……）
      return false
    } finally {
      busyKey.value = null
    }
  }

  function equip(entry: WardrobeItem) {
    return run(entry.item.id, () => equipDecoration(entry.item.id, { apiBase }))
  }

  function unequip(kind: DecorationKind) {
    return run(kind, () => unequipDecoration(kind, { apiBase }))
  }

  return {
    items,
    loaded,
    failed,
    busyKey: computed(() => busyKey.value),
    load,
    equip,
    unequip
  }
}
