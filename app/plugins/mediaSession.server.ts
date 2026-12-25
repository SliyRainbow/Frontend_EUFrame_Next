/**
 * SSR 首屏渲染前为尚未持有媒体会话的浏览器签发媒体访问会话 Cookie（详见 `utils/mediaSession.ts`）。
 */
import { appendResponseHeader } from 'h3'
import { defineNuxtPlugin, useRequestEvent, useRequestHeaders } from '#imports'
import { requestMediaSession } from '../utils/mediaSession'

export default defineNuxtPlugin({
  name: 'media-session',
  parallel: true,
  async setup() {
    const event = useRequestEvent()
    if (!event) return
    const { cookie } = useRequestHeaders(['cookie'])
    // 领不到也不耽误渲染：页面上的媒体请求会自己领，第一页最多有几张图要刷新才出来
    const cookies = await requestMediaSession(cookie, headers => $fetch.raw('/api/v1/media/session', { headers }))
      .catch(() => [])
    for (const value of cookies) appendResponseHeader(event, 'set-cookie', value)
  }
})
