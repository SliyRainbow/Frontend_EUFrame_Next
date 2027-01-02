import { getCurrentScope, onScopeDispose, toValue, watch, type MaybeRefOrGetter } from 'vue'

/**
 * 在存在未保存修改时挂载浏览器原生 `beforeunload` 离开确认守卫，并在恢复干净或作用域销毁时解绑。
 */
export function useBeforeUnloadGuard(
  dirty: MaybeRefOrGetter<boolean>,
  resolveDirty?: () => boolean
): void {
  let bound = false

  function warnBeforeUnload(event: BeforeUnloadEvent) {
    if (resolveDirty ? resolveDirty() : toValue(dirty)) event.preventDefault()
  }

  function sync(isDirty: boolean) {
    if (typeof window === 'undefined') return
    if (isDirty && !bound) {
      window.addEventListener('beforeunload', warnBeforeUnload)
      bound = true
    } else if (!isDirty && bound) {
      window.removeEventListener('beforeunload', warnBeforeUnload)
      bound = false
    }
  }

  watch(() => Boolean(toValue(dirty)), sync, { immediate: true })

  if (getCurrentScope()) {
    onScopeDispose(() => sync(false))
  }
}
