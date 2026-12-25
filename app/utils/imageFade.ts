/**
 * 在图片加载和解码完成后执行淡入过渡。
 *
 * 已完成加载的图片保持现有显示状态。过渡结束后清除临时内联样式，
 * 保留组件自身的透明度和交互样式。懒加载由组件的 SSR 属性控制。
 */
const FADE_MS = 280
const FADE_EASING = 'cubic-bezier(0.2, 0, 0, 1)'
/** 过渡结束后清掉内联 transition，避免影响图片自身的 hover 变换。 */
const TRANSITION_CLEANUP_MS = FADE_MS + 40
/** 正在等待加载的标记，供 CSS 加载态流光与测试识别。 */
export const IMAGE_PENDING_ATTR = 'data-img-pending'
/** 声明由组件自身接管解码与交叉淡入过渡的图片标记（如悬停多图轮播层），跳过全局透明接管与加载流光。 */
export const IMAGE_FADE_IGNORE_ATTR = 'data-img-fade-ignore'
/** 提前预热视口附近懒加载图片的距离（约 1.3 屏），避免滚入视线才开始跨网下载。 */
const PREWARM_MARGIN = '1200px 0px'
const APP_CONTENT_SELECTOR = '[data-testid="app-content"]'
/** 富文本正文与评论插图保持净化器声明的原生懒加载语义，避免长图文详情一次性预取全部大图。 */
const RICH_TEXT_BOUNDARY_SELECTOR = '[data-testid="article-rich-text"], .comment-rich'

function prefersReducedMotion() {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** 清除加载标记，并按动态效果偏好恢复图片的组件样式。 */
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
  if (img.hasAttribute(IMAGE_FADE_IGNORE_ATTR) || tracked.has(img)) return
  tracked.add(img)
  // 已完成加载的图片保持现有状态，包括浏览器报告的加载失败。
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
    // 图片解码完成后再显示，避免渐进式图像的中间状态参与过渡。
    if (typeof img.decode === 'function') {
      img.decode().then(settle, settle)
      return
    }
    settle()
  }, { once: true })
  // 加载失败时同样清除临时透明度，使组件可以展示失败状态。
  img.addEventListener('error', settle, { once: true })

  // 处理监听器注册期间完成加载的情况。
  if (img.complete) settle()
}

/**
 * 接管 `root` 下现有的以及之后插入的所有 `<img>`：
 * - 为尚未解码完成的图片标记 `data-img-pending` 并在完成后执行淡入；
 * - 对进入滚动容器 `1200px` 预热区内的 `loading="lazy"` 图片提前切为 `eager`，
 *   让封面图在滚入用户视线前就启动拉取，降低慢网下空白占位停留时间。
 *
 * @returns 断开观察器的清理函数；已注册图片的显示状态保持不变。
 */
export function observeImageFade(root: ParentNode & Node = document): () => void {
  const tracked = new WeakSet<HTMLImageElement>()
  const prewarmObservers = new WeakMap<Element, IntersectionObserver>()
  const activeObservers = new Set<WeakRef<IntersectionObserver>>()
  let viewportObserver: IntersectionObserver | null = null

  const createPrewarmObserver = (scrollRoot: Element | null): IntersectionObserver => {
    const io = new IntersectionObserver((entries, activeObserver) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const img = entry.target as HTMLImageElement
        if (img.getAttribute('loading') === 'lazy') {
          img.loading = 'eager'
        }
        activeObserver.unobserve(img)
      }
    }, { root: scrollRoot, rootMargin: PREWARM_MARGIN })
    if (typeof WeakRef === 'function') {
      activeObservers.add(new WeakRef(io))
    }
    return io
  }

  const getPrewarmObserver = (scrollRoot: Element | null): IntersectionObserver | null => {
    if (typeof IntersectionObserver !== 'function') return null
    if (scrollRoot === null) {
      viewportObserver ??= createPrewarmObserver(null)
      return viewportObserver
    }
    let io = prewarmObservers.get(scrollRoot)
    if (!io) {
      io = createPrewarmObserver(scrollRoot)
      prewarmObservers.set(scrollRoot, io)
    }
    return io
  }

  const prepare = (img: HTMLImageElement) => {
    if (img.hasAttribute(IMAGE_FADE_IGNORE_ATTR)) return
    const isNew = !tracked.has(img)
    prepareImageFade(img, tracked)
    if (
      isNew
      && !img.complete
      && img.getAttribute('loading') === 'lazy'
      && !img.closest(RICH_TEXT_BOUNDARY_SELECTOR)
    ) {
      const scrollRoot = img.closest(APP_CONTENT_SELECTOR)
      getPrewarmObserver(scrollRoot)?.observe(img)
    }
  }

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

  return () => {
    observer.disconnect()
    viewportObserver?.disconnect()
    viewportObserver = null
    activeObservers.forEach(ref => ref.deref()?.disconnect())
    activeObservers.clear()
  }
}
