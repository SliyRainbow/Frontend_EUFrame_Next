/**
 * 首屏之前给没有媒体会话的浏览器领一个（原因见 utils/media-session）。已有会话的请求什么都不做。
 */
import { appendResponseHeader } from 'h3'
import { defineNuxtPlugin, useRequestEvent, useRequestHeaders } from '#imports'
import { requestMediaSession } from '../utils/media-session'

export default defineNuxtPlugin({
  name: 'media-session',
  async setup() {
    const event = useRequestEvent()
    if (!event) return
    const { cookie } = useRequestHeaders(['cookie'])
    // 领不到也不耽误渲染：页面上的媒体请求会自己领，第一页最多有几张图要刷新才出来
    const cookies = await requestMediaSession(cookie, headers => $fetch.raw('/api/content/media-session', { headers }))
      .catch(() => [])
    for (const value of cookies) appendResponseHeader(event, 'set-cookie', value)
  }
})
