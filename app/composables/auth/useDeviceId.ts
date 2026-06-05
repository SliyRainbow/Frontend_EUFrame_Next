/**
 * 浏览器稳定 deviceId。
 *
 * 用途：未登录用户给 WebSocket 当 uid 用，让"在看人数"统计能识别"同一台设备多次刷新"
 * 是同一个人，避免每次刷新都产生一个幽灵观众。
 *
 * 不当鉴权用 ——只是统计意义上的"同一浏览器"识别符。localStorage 跨标签页共享但
 * 跨浏览器/无痕模式不共享，正合适。
 *
 * 不写到敏感存储（不是 cookie，不发后端 cookie 给鉴权用），所以不在 logout 时清。
 */
const STORAGE_KEY = 'euframe_device_id'

/** 12 字节随机 base36，约 58 bit 熵；冲撞概率对 ID 用途够了 */
function generateId(): string {
  const arr = new Uint8Array(12)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr)
  } else {
    for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256)
  }
  return Array.from(arr, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 16)
}

/**
 * 拿到当前浏览器的 deviceId。客户端调用——SSR 阶段返回 null。
 * 缓存到模块级变量避免重复读 localStorage。
 */
let cached: string | null = null

export function getOrCreateDeviceId(): string | null {
  if (typeof window === 'undefined') return null
  if (cached) return cached
  try {
    const existing = window.localStorage.getItem(STORAGE_KEY)
    if (existing) {
      cached = existing
      return cached
    }
    const fresh = generateId()
    window.localStorage.setItem(STORAGE_KEY, fresh)
    cached = fresh
    return fresh
  } catch {
    // 隐私模式 / localStorage 被禁：退化为内存 ID，至少同一个 SPA 会话内稳定
    cached = generateId()
    return cached
  }
}
