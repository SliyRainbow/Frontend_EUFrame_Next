/**
 * 去除内部路由路径中的查询参数（`?`）与锚点片段（`#`），返回纯净路径。
 */
export function cleanRoutePath(to: string): string {
  return to.split(/[?#]/)[0] ?? to
}
