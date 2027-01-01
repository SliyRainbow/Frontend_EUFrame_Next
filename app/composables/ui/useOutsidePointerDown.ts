import { getCurrentScope, onScopeDispose, toValue, watch, type MaybeRefOrGetter } from 'vue'

export type OutsidePointerTarget = MaybeRefOrGetter<HTMLElement | null | undefined>

/**
 * 监听容器外部的 `pointerdown` 事件（用于菜单、下拉选择、气泡弹层的点击外部关闭）。
 *
 * 仅在 `enabled` 为真时向 `document` 注册监听，避免折叠态组件常驻全局事件；
 * 关闭或当前响应式作用域销毁时自动移除监听。
 */
export function useOutsidePointerDown(
  targets: OutsidePointerTarget | readonly OutsidePointerTarget[],
  onOutside: (event: PointerEvent) => void,
  enabled: MaybeRefOrGetter<boolean> = true
): void {
  let listening = false

  function isInsideTarget(target: Node | null): boolean {
    if (!target) return false
    const list = Array.isArray(targets) ? targets : [targets]
    return list.some(item => toValue(item)?.contains(target) ?? false)
  }

  function handleDocumentPointerDown(event: PointerEvent): void {
    if (!toValue(enabled)) return
    const target = event.target instanceof Node ? event.target : null
    if (isInsideTarget(target)) return
    onOutside(event)
  }

  function setListening(active: boolean): void {
    if (typeof document === 'undefined' || listening === active) return
    listening = active
    if (active) {
      document.addEventListener('pointerdown', handleDocumentPointerDown)
    } else {
      document.removeEventListener('pointerdown', handleDocumentPointerDown)
    }
  }

  watch(() => Boolean(toValue(enabled)), (active) => {
    setListening(active)
  }, { immediate: true })

  if (getCurrentScope()) {
    onScopeDispose(() => {
      setListening(false)
    })
  }
}
