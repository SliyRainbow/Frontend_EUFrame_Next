/**
 * 观察一个元素的宽度（ResizeObserver），挂载前为 0。
 *
 * 用来按「容器」而不是视口决定版式：左侧导航展开与收起时，同一块屏幕留给内容的宽度差出两百多像素，
 * 按视口断点排版会在导航展开时挤爆、收起时空出一大片。
 * 挂载前恒为 0，服务端与水合首帧一致，所以只适合决定「宽了才出现」的东西，不要拿它决定首屏主体。
 */
import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

export function useElementWidth(target: Readonly<Ref<HTMLElement | null>>): Readonly<Ref<number>> {
  const width = ref(0)
  let observer: ResizeObserver | null = null

  onMounted(() => {
    const element = target.value
    if (!element) return
    width.value = element.getBoundingClientRect().width
    if (typeof ResizeObserver === 'undefined') return
    observer = new ResizeObserver(([entry]) => {
      if (entry) width.value = entry.contentRect.width
    })
    observer.observe(element)
  })
  onBeforeUnmount(() => { observer?.disconnect() })

  return width
}
