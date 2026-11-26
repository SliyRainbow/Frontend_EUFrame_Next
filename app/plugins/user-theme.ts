/**
 * 把用户自己的主题写进页面：一段只给 CSS 变量赋值的样式，外加 &lt;html data-site-background&gt;（有整站背景时）。
 *
 * 服务端渲染时当前用户的资料已由 auth-session 插件填好（含正在用的主题），首屏 HTML 里就带着样式，
 * 不会先闪一下默认的样子。主题只对本人生效：读的是当前登录用户自己的资料；退出登录资料清空，样式随之撤掉。
 * 编辑器里改动时读的是草稿，整站实时跟着变。
 */
import { computed } from 'vue'
import { defineNuxtPlugin, useHead, useRoute } from '#imports'
import { useUserTheme } from '../composables/theme/useUserTheme'
import { themeStyle } from '../features/theme/model/theme-style'

function isBackofficePath(path: string): boolean {
  return path === '/admin' || path.startsWith('/admin/') || path === '/merchant' || path.startsWith('/merchant/')
}

export default defineNuxtPlugin({
  name: 'user-theme',
  setup() {
    const route = useRoute()
    const { active } = useUserTheme()
    // 管理后台与商户工作台使用标准 MD3 表面与排版，避免个人壁纸、花体或超大圆角影响高密度表格与审核阅读。
    const style = computed(() => (!isBackofficePath(route.path) && active.value ? themeStyle(active.value) : null))
    useHead({
      // data-* 不是布尔属性；false 会被写成字符串，仍会命中背景 CSS。
      // 没有背景时用 null 移除标记，默认主题保持实色底。
      htmlAttrs: { 'data-site-background': computed(() => style.value?.siteBackground ?? null) },
      style: computed(() => (style.value?.css ? [{ key: 'user-theme', textContent: style.value.css }] : []))
    })
  }
})
