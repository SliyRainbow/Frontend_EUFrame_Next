/**
 * URL 协议白名单工具。
 *
 * 防御目标：后端返回的图片/横幅 URL 直接绑到 :src / backgroundImage 时，
 * 攻击者一旦能往后端写脏数据（比如 SQL 注入 / 鉴权绕过 / 内部用户输入），
 * 就能让浏览器执行任意脚本：
 *   - `javascript:alert(1)` 在 `<a href>` / 老浏览器 `<img src>` 仍可能被求值
 *   - `data:text/html,...` 在 `<iframe>` / 某些跨域场景可注入
 *   - `vbscript:` 老 IE 残留
 *
 * 这里只允许：
 *   - http(s):// 完整 URL
 *   - 站内相对路径（以 / 开头）
 *   - 协议相对的 //example.com/...
 *   - data:image/* （头像 base64 上传场景，明确允许）
 *
 * 其它（包括 javascript: / vbscript: / 空字符串 / 异常 URL）一律返回空字符串，
 * 让 <img>/<a> 退化为不渲染、不可点击，比 v-html 风格的"能打开但跳到危险地址"安全得多。
 */

const SAFE_PROTOCOLS = new Set(['http:', 'https:'])

/**
 * 把任意来源的字符串 normalize 为可安全绑定到 :src / :href / backgroundImage 的 URL。
 *
 * @param raw  来源字符串；通常是后端返回的 `profile.avatar` / `comment.imageUrl` 等
 * @param fallback  raw 不安全或为空时返回什么；默认空串（让浏览器不加载）
 */
export function safeUrl(raw: string | null | undefined, fallback = ''): string {
  if (!raw) return fallback
  const trimmed = String(raw).trim()
  if (!trimmed) return fallback

  // 站内相对路径（最常见），直接放行——天然继承当前 origin 的安全策略
  if (trimmed.startsWith('/')) return trimmed

  // data:image/*  允许（头像裁剪 / 占位图常见），其它 data: 全拒
  if (trimmed.toLowerCase().startsWith('data:image/')) return trimmed

  // 协议相对：//cdn.example.com/foo —— 浏览器会自动用当前 protocol 补全
  if (trimmed.startsWith('//')) return trimmed

  // 完整 URL：解析 protocol 检查白名单
  try {
    const u = new URL(trimmed)
    if (SAFE_PROTOCOLS.has(u.protocol)) return trimmed
  } catch {
    // 解析失败 → 不是合法 URL，丢弃
  }

  return fallback
}

/**
 * 给 backgroundImage CSS 用：
 *   :style="{ backgroundImage: bgImage(profile.banner) }"
 *
 * 拼好 url(...) + 安全清洗，banner 缺失或不安全时返回 undefined（让 Vue 不渲染该样式）。
 * 同时 escape 一下 url 内的引号 / 反斜杠，避免 CSS 语法注入。
 */
export function bgImage(raw: string | null | undefined): string | undefined {
  const safe = safeUrl(raw)
  if (!safe) return undefined
  // CSS url(...) 里的危险字符仅限制于反斜杠和引号；做最小转义
  const escaped = safe.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  return `url("${escaped}")`
}
