/**
 * 图片"加载完再淡入"。
 *
 * 为什么是脚本而不是 CSS：`<img>` 没有"已加载"的样式钩子，纯 CSS 做不出"整张图解码完才显形"；
 * 而给近百处图片逐个换成图片组件，收益不抵改动面，这里统一接管。
 *
 * 两条硬规则：
 *   1. 已经就绪的图（`complete` 为真，即缓存命中/水合前就画出来了）直接跳过——
 *      把它重新隐藏再淡入，等于每次进页面都闪一下，比不淡更糟。
 *   2. 淡入写内联样式而不是 class：图片上可能已经写了 `opacity-60` / `opacity-70`
 *      这类设计值，收尾时清空内联 `opacity`，控制权就交还给样式表。
 *
 * 懒加载本身不在这里做：它必须写进 SSR 出来的 `<img loading="lazy">`，
 * 等 JS 跑起来再补属性，浏览器早就把图抓完了。
 */
const FADE_MS = 280
const FADE_EASING = 'cubic-bezier(0.2, 0, 0, 1)'
/** 过渡结束后清掉内联 transition，避免影响图片自身的 hover 变换。 */
const TRANSITION_CLEANUP_MS = FADE_MS + 40
/** 正在等待加载的标记，给调试和测试用。 */
export const IMAGE_PENDING_ATTR = 'data-img-pending'

function prefersReducedMotion() {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** 整张图到位：去掉占位标记，把 opacity 交还给样式表（顺带走一段过渡）。 */
function reveal(img: HTMLImageElement) {
  img.removeAttribute(IMAGE_PENDING_ATTR)

  // 过渡必须先于 opacity 变化写入，否则这一次变化不会触发动画
  if (prefersReducedMotion()) {
    img.style.transition = ''
    img.style.opacity = ''
    return
  }

  img.style.transition = `opacity ${FADE_MS}ms ${FADE_EASING}`
  img.style.opacity = ''
  window.setTimeout(() => {
    img.style.transition = ''
  }, TRANSITION_CLEANUP_MS)
}

/**
 * 接管单张图片。对同一个元素重复调用是安全的（内部去重）。
 */
export function prepareImageFade(img: HTMLImageElement, tracked: WeakSet<HTMLImageElement>) {
  if (tracked.has(img)) return
  tracked.add(img)
  // 已经加载好（含加载失败的破图）：保持现状，不重播淡入
  if (img.complete) return

  img.style.opacity = '0'
  img.setAttribute(IMAGE_PENDING_ATTR, '')

  let settled = false
  const settle = () => {
    if (settled) return
    settled = true
    reveal(img)
  }

  img.addEventListener('load', () => {
    // decode() 保证"整张图解完"再显形：渐进式 JPEG 会一层层刷出来，那正是要遮住的过程
    if (typeof img.decode === 'function') {
      img.decode().then(settle, settle)
      return
    }
    settle()
  }, { once: true })
  // 加载失败（404 / 断网）也要放出来，否则那块地方永远透明
  img.addEventListener('error', settle, { once: true })

  // 挂监听之前就已经加载完（缓存命中、MutationObserver 回调滞后）的竞态
  if (img.complete) settle()
}

/**
 * 接管 `root` 下现有的以及之后插入的所有 `<img>`。
 *
 * @returns 取消接管（断开 MutationObserver）；已接管的图片状态不再回滚。
 */
export function observeImageFade(root: ParentNode & Node = document): () => void {
  const tracked = new WeakSet<HTMLImageElement>()
  const prepare = (img: HTMLImageElement) => prepareImageFade(img, tracked)

  root.querySelectorAll('img').forEach(prepare)

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      record.addedNodes.forEach((node) => {
        if (node.nodeType !== Node.ELEMENT_NODE) return
        const element = node as Element
        if (element instanceof HTMLImageElement) prepare(element)
        element.querySelectorAll('img').forEach(prepare)
      })
    }
  })
  observer.observe(root, { childList: true, subtree: true })

  return () => observer.disconnect()
}
