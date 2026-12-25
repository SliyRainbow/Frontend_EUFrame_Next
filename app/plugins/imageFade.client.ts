/**
 * 在全站初始异步 Suspense 水合全部完成（`app:suspense:resolve`）后再注册图片淡入与懒加载预热观察器。
 *
 * Nuxt 4 中 `app:mounted` 触发于同步根组件挂载之时，此时 `<NuxtLayout>` 与 `<NuxtPage>` 内部的
 * 异步页面组件仍处于 `isHydrating === true` 的 `__asyncHydrate` 阶段；若在 `app:mounted` 提前接管 DOM，
 * 预热观察器与待加载标记会先于子组件水合改写 SSR `<img>` 的 `loading="lazy"` -> `loading="eager"`，
 * 导致开发态成批抛出 Vue Hydration attribute mismatch 告警。
 */
import { observeImageFade } from '../utils/imageFade'

export default defineNuxtPlugin((nuxtApp) => {
  let stopObserving: (() => void) | undefined

  const startObserving = () => {
    if (stopObserving || typeof document === 'undefined') return
    stopObserving = observeImageFade(document)
  }

  nuxtApp.hook('app:suspense:resolve', startObserving)
  nuxtApp.hook('app:mounted', () => {
    if (!nuxtApp.isHydrating) startObserving()
  })
  nuxtApp.vueApp.onUnmount(() => {
    stopObserving?.()
    stopObserving = undefined
  })
})
