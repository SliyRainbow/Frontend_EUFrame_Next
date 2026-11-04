/**
 * 用脚本读取的媒体文件（字幕、歌词）。
 *
 * 站内的媒体地址每次都要鉴权；旧站上传的文件还会再跳到媒体网关，网关只认本浏览器的会话 cookie。
 * 所以读站内地址要带上 cookie；别的网站的地址不带（浏览器本来也不会把本站 cookie 给它）。
 */

/** 字幕文件的上限与上传限制一致（upload-policy 的 subtitle.maxBytes） */
export const MAX_SUBTITLE_BYTES = 10 * 1024 * 1024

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
 * 把字幕取下来交给播放器：Artplayer 自己取字幕时不带 cookie，跳到媒体网关后会被拒，
 * 这里带着 cookie 取，交给播放器的是本页生成的 blob: 地址。用完要 URL.revokeObjectURL。
 */
export async function loadSubtitleBlobUrl(url: string, options: { fetcher?: typeof fetch } = {}): Promise<string> {
  const response = await (options.fetcher ?? fetch)(url, { credentials: mediaRequestCredentials(url) })
  if (!response.ok) throw new Error(`subtitle-request-failed:${response.status}`)
  if (Number(response.headers.get('content-length') ?? 0) > MAX_SUBTITLE_BYTES) throw new Error('subtitle-too-large')
  const blob = await response.blob()
  if (blob.size > MAX_SUBTITLE_BYTES) throw new Error('subtitle-too-large')
  return URL.createObjectURL(blob)
}
