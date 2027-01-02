/**
 * 在管理后台（`/admin/**`）或商户平台（`/merchant/**`）页面实时切换语言时，
 * 按需加载并合并目标语言的后台增量词典，避免公共页面预打包后台文案。
 *
 * 注意：插件在组件 `setup()` 之外执行，直接读取 `nuxtApp.$i18n` 而非组合式 i18n API。
 */
import { watch } from 'vue'
import { defineNuxtPlugin, useRoute } from '#imports'
import { loadScopedLocale, resolveScopedLocaleForPath } from '../i18n/loadScopedLocale'

export default defineNuxtPlugin({
  name: 'backoffice-locale',
  setup(nuxtApp) {
    if (import.meta.server) return

    const route = useRoute()
    const i18n = nuxtApp.$i18n
    if (!i18n) return

    nuxtApp.hook('i18n:beforeLocaleSwitch', async ({ newLocale }) => {
      const scope = resolveScopedLocaleForPath(route.path)
      if (!scope) return
      await loadScopedLocale(nuxtApp, scope, newLocale)
    })

    watch(
      () => i18n.locale.value,
      (nextLocale) => {
        const scope = resolveScopedLocaleForPath(route.path)
        if (!scope) return
        void loadScopedLocale(nuxtApp, scope, nextLocale)
      }
    )
  }
})
