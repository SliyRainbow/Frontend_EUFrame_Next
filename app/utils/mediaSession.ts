/**
 * 浏览器的媒体会话（HttpOnly cookie euframe_media，由后端 MediaSessionCookies 签发）。
 *
 * 媒体网关的链接只认发给它的那个浏览器会话。没有会话的浏览器打开第一页时，页面上的图会同时向后端要链接，
 * 各自领到一个新会话，最后只有一个 cookie 留得下来，其余的图会被网关拒绝。所以服务端渲染第一页时先替它领一个，
 * 随页面一起下发。
 */
export const MEDIA_SESSION_COOKIE = 'euframe_media'

export function hasMediaSession(cookieHeader: string | undefined): boolean {
  return (cookieHeader ?? '').split(';').some(part => part.trim().startsWith(`${MEDIA_SESSION_COOKIE}=`))
}

/** 需要时向后端领一个会话，返回要随页面下发的 Set-Cookie；只放行媒体会话这一个 cookie。 */
export async function requestMediaSession(
  cookieHeader: string | undefined,
  fetchSession: (headers: Record<string, string>) => Promise<{ headers: Headers }>
): Promise<string[]> {
  if (hasMediaSession(cookieHeader)) return []
  const response = await fetchSession(cookieHeader ? { cookie: cookieHeader } : {})
  return response.headers.getSetCookie().filter(value => value.startsWith(`${MEDIA_SESSION_COOKIE}=`))
}
