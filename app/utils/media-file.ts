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
