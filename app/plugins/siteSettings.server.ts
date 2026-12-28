/**
 * SSR 阶段并行预热公开站点设置。
 *
 * 与 `authSession.server.ts`、`mediaSession.server.ts` 并发启动，避免全局路由中间件
 * `site-policy.global.ts` 等待插件结束后再串行拉取 `/api/v1/system/settings`。
 */
import { defineNuxtPlugin } from '#imports'
import { useSiteSettings } from '../composables/system/useSiteSettings'

export default defineNuxtPlugin({
  name: 'site-settings',
  parallel: true,
  async setup() {
    await useSiteSettings().ensureLoaded()
  }
})
