/**
 * 应用内滚动位置缓存（共享单例）。
 *
 */
import { reactive } from 'vue'

/** fullPath → main 的 scrollTop。 */
const scrollMap = reactive<Record<string, number>>({})

function recordScroll(fullPath: string, top: number) {
  scrollMap[fullPath] = top
}

/** 取出并清掉记录——用过即弃，避免"曾经停过 200，往下滑到顶，再返回又跳回 200"。 */
function consumeScroll(fullPath: string): number | undefined {
  if (!(fullPath in scrollMap)) return undefined
  const v = scrollMap[fullPath]
  delete scrollMap[fullPath]
  return v
}

export function useNavigationHistory() {
  return {
    recordScroll,
    consumeScroll
  }
}
