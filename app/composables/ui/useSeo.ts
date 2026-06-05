/**
 * 页面级 SEO 头封装。把 title / description / OG / Twitter card / canonical / robots
 * 这一套样板代码集中到一个 composable 里，每个页面只关心自己的 title 和 description。
 *
 * 设计原则：
 * - SSR-safe：所有逻辑只读响应式输入与 useRequestURL，不依赖 onMounted/window。
 * - 不做 i18n：调用方负责 t() 出最终字符串后传进来。
 * - title 不带网站名后缀——nuxt.config 的 titleTemplate '%s - EUFrame NEXT' 会自动拼。
 *
 * **不再支持 rawTitle 这条特殊路径**。历史教训：
 *   早期为了让首页用反向顺序（"网站名 - 副标题"），引入了 rawTitle 选项让 useSeo 内部
 *   写 titleTemplate: '%s' 覆盖全局。但这会**跨路由泄漏**——SPA 切换到下一个页面时
 *   旧页面的 useHead 条目还没销毁，'%s' 临时把全局模板顶替掉，导致新页面 <title>
 *   只剩页面名没拼网站名（刷新一下又恢复，因为旧条目没了）。
 *   现在让首页跟其它页一样走 titleTemplate 拼接：title='下一代…' → 渲染为
 *   "下一代… - EUFrame NEXT"。如果首页坚持要"网站名在前"，应该改全局 titleTemplate
 *   为函数形式区分首页 vs 其它页，而不是页面级 hack。
 *
 * 不做 hreflang 的原因：
 * - 当前 @nuxtjs/i18n strategy='no_prefix'，zh-CN / en-US 共用同一个 URL，靠 cookie 切。
 *   hreflang 的设计前提是"同一内容的不同语言版本在不同 URL"——在 no_prefix 下两边
 *   href 都指向同一 URL，反而会让搜索引擎困惑。
 *
 * 调用示例：
 *   useSeo({
 *     title: t('seo.gallery.title'),
 *     description: t('seo.gallery.description')
 *   })
 *
 * 私人页 noindex：
 *   useSeo({
 *     title: t('seo.account.profile'),
 *     description: t('seo.home.description'),
 *     robots: 'noindex,follow'
 *   })
 */
import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { useHead, useRequestURL } from '#imports'

export interface SeoOptions {
  /** 页面标题，不带 ' - EUFrame NEXT' 后缀；titleTemplate 会自动拼接 */
  title?: MaybeRefOrGetter<string>
  /** Meta description；建议 70-90 个汉字，第一句独立可读 */
  description?: MaybeRefOrGetter<string>
  /** OG/Twitter card 图片 URL，缺省走 /og-default.png */
  image?: MaybeRefOrGetter<string | null | undefined>
  /**
   * robots：对私人页传 'noindex,follow'，允许爬虫抓取链接但不索引页面本身。
   * 列表分页 ?page=2+ 也应传这个值。
   */
  robots?: MaybeRefOrGetter<string | undefined>
  /**
   * og:type，公开内容详情页（视频、文章等）建议传 'article'，其余用默认 'website'。
   */
  ogType?: MaybeRefOrGetter<string | undefined>
}

const DEFAULT_OG_IMAGE = '/og-default.png'

export function useSeo(options: SeoOptions = {}) {
  const url = useRequestURL()

  // Canonical URL：去掉所有 query 与 hash，只保留 origin + pathname。
  // 防止 ?utm_xxx / ?from=feed 这类附加参数被搜索引擎当成不同页面，权重被稀释。
  const canonical = computed(() => `${url.origin}${url.pathname}`)

  const description = computed(() => toValue(options.description) ?? '')
  // title 必须包成 computed ref，再 ref 形式传给 useHead——
  // Unhead 对 function 形式的 title 在 SSR + hydration 时序下行为不稳定，
  // 用 ref Unhead 会解包后再过 titleTemplate，行为稳定。
  //
  // 关键：title 没传时返回 undefined（**不是空串**），让 Unhead 走全局默认 title。
  // 之前返回 '' 会把全局 'EUFrame NEXT - 下一代…' 顶替成空串，首页 <title> 就只剩
  // ' - EUFrame NEXT'（前面空）。
  const title = computed(() => {
    const v = toValue(options.title)
    return v ? v : undefined
  })
  const image = computed(() => {
    const raw = toValue(options.image)
    if (!raw) return `${url.origin}${DEFAULT_OG_IMAGE}`
    // 相对 URL 转绝对：OG image 必须是绝对地址，否则各社交平台抓取会失败。
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw
    if (raw.startsWith('/')) return `${url.origin}${raw}`
    return `${url.origin}/${raw}`
  })

  useHead({
    title,
    meta: () => {
      const list: Array<{ name?: string; property?: string; content: string }> = []
      const desc = description.value
      if (desc) {
        list.push({ name: 'description', content: desc })
        list.push({ property: 'og:description', content: desc })
        list.push({ name: 'twitter:description', content: desc })
      }
      const t = title.value
      if (t) {
        // og:title / twitter:title 应使用页面真实标题（不含网站名后缀），便于社交卡片紧凑展示。
        list.push({ property: 'og:title', content: t })
        list.push({ name: 'twitter:title', content: t })
      }
      const og = toValue(options.ogType)
      if (og) list.push({ property: 'og:type', content: og })

      list.push({ property: 'og:url', content: canonical.value })
      list.push({ property: 'og:image', content: image.value })
      list.push({ name: 'twitter:image', content: image.value })

      const robots = toValue(options.robots)
      if (robots) list.push({ name: 'robots', content: robots })
      return list
    },
    link: () => [
      { rel: 'canonical', href: canonical.value }
    ]
  })
}
