/**
 * 幂等请求键：优先用浏览器的 crypto.randomUUID；非安全上下文（http 访问的局域网预览）没有它，退回随机的 v4 形态。
 * 回退值只用作幂等键，不承担安全用途。
 */
export function createUuid(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16)
    const value = character === 'x' ? random : (random & 0x3) | 0x8
    return value.toString(16)
  })
}
