import { toValue, watch, type MaybeRefOrGetter } from 'vue'
import {
  ensureMaterialWebGroups,
  type MaterialWebGroupKey
} from '../../runtime/materialWebLoader.client'

/**
 * 在客户端声明当前组件依赖的 Material Web 懒加载分组。
 *
 * - 未传 `active` 时在客户端 setup 阶段立即触发 `loader.ensureGroups(groups)`，确保首次渲染即可升级；
 * - 传入响应式的 `active`（如抽屉、弹窗、迷你播放条的可见状态）时，仅在变为 `true` 时触发加载，
 *   避免常驻壳层组件在未打开时拉取多余的懒加载分组。
 */
export function useMaterialWebGroups(
  groups: readonly MaterialWebGroupKey[],
  active?: MaybeRefOrGetter<boolean>
): void {
  if (typeof window === 'undefined' || groups.length === 0) return

  if (active === undefined) {
    void ensureMaterialWebGroups(groups)
    return
  }

  watch(
    () => Boolean(toValue(active)),
    (isActive) => {
      if (isActive) void ensureMaterialWebGroups(groups)
    },
    { immediate: true }
  )
}
