/**
 * 用脚本读取的媒体文件（字幕、歌词）。
 *
 * 站内的媒体地址每次都要鉴权；旧站上传的文件还会再跳到媒体网关，网关只认本浏览器的会话 cookie。
 * 所以读站内地址要带上 cookie；别的网站的地址不带（浏览器本来也不会把本站 cookie 给它）。
 */

export function mediaRequestCredentials(
  url: string,
  locationHref = typeof location !== 'undefined' ? location.href : 'https://localhost/'
): RequestCredentials {
  try {
    return new URL(url, locationHref).origin === new URL(locationHref).origin ? 'include' : 'omit'
  } catch {
    return 'omit'
  }
}

/**
 * 校验并规范化脚本按字节拉取的文本媒体地址（如字幕、歌词）：仅允许同源 http(s) 或无内嵌凭据的外部 https 地址。
 */
export function safeMediaTextUrl(
  value: string,
  locationHref = typeof location !== 'undefined' ? location.href : 'https://localhost/'
): string {
  try {
    const parsed = new URL(value, locationHref)
    const current = new URL(locationHref)
    if (parsed.username || parsed.password) return ''
    if (parsed.origin === current.origin && (parsed.protocol === 'http:' || parsed.protocol === 'https:')) return parsed.href
    return parsed.protocol === 'https:' ? parsed.href : ''
  } catch {
    return ''
  }
}
