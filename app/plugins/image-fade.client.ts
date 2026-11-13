/**
 * 全站图片淡入：等整张图加载并解码完成后才显形。
 *
 * 懒加载不在这里做——`loading="lazy"` 必须出现在 SSR 输出的 `<img>` 上，等 JS 跑起来
 * 再补属性浏览器早就抓完了。本插件只接管"显形时机"，实现见 utils/image-fade。
 */
import { observeImageFade } from '../utils/image-fade'

export default defineNuxtPlugin((nuxtApp) => {
  // 等节点都水合完再扫一遍，避免把还没插进文档的图片算进来
  nuxtApp.hook('app:mounted', () => {
    observeImageFade(document)
  })
})
