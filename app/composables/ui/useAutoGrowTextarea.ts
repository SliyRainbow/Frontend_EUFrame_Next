/**
 * 让 textarea 随内容长高，超过上限后转为内部滚动。
 *
 * 高度不用 CSS 表达（`field-sizing: content` 目前只有 Chromium 支持），所以按 scrollHeight
 * 算。只监听值本身而不是 input 事件：外部清空草稿（提交成功）同样要收回高度。
 */
import { nextTick, onMounted, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'

export function useAutoGrowTextarea(value: MaybeRefOrGetter<string>, maxHeight = 220) {
  const el = ref<HTMLTextAreaElement | null>(null)

  function resize() {
    const node = el.value
    if (!node) return
    node.style.height = 'auto'
    node.style.height = `${Math.min(node.scrollHeight, maxHeight)}px`
    node.style.overflowY = node.scrollHeight > maxHeight ? 'auto' : 'hidden'
  }

  watch(() => toValue(value), () => { void nextTick(resize) })
  // 元素可能因为 v-if 迟到挂载（内联回复框），挂上就先量一次
  watch(el, () => { void nextTick(resize) })
  onMounted(resize)

  return { el, resize }
}
