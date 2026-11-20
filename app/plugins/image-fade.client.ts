/**
 * 在应用水合后注册图片淡入观察器，并在应用卸载时释放观察资源。
 * 图片加载策略由各组件的 SSR 属性声明。
 */
import { observeImageFade } from '../utils/image-fade'

export default defineNuxtPlugin((nuxtApp) => {
  let stopObserving: (() => void) | undefined
  nuxtApp.hook('app:mounted', () => {
    stopObserving = observeImageFade(document)
  })
  nuxtApp.vueApp.onUnmount(() => stopObserving?.())
})
