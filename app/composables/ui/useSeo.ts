/**
 * 页面级 SEO 头封装。把 title / description / OG / Twitter card / canonical / robots
 * 这一套样板代码集中到一个 composable 里，每个页面只关心自己的 title 和 description。
 */
import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { useHead, useRequestURL, useRuntimeConfig, useSeoMeta } from '#imports'
import { useSiteSettings } from '../system/useSiteSettings'
import { resolveSiteOrigin, resolveSiteUrl } from '../../utils/siteUrl'

export interface SeoOptions {
  /** 页面标题，不带站点后缀；titleTemplate 会自动拼接 */
  title?: MaybeRefOrGetter<string>
  /** Meta description；建议 70-90 个汉字，第一句独立可读 */
  description?: MaybeRefOrGetter<string>
  /** OG/Twitter card 图片 URL，缺省优先读取后台 site_basic.ogImageUrl，再回退 /og-default.png */
  image?: MaybeRefOrGetter<string | null | undefined>
  /**
   * robots：对私人页传 'noindex,follow'，允许爬虫抓取链接但不索引页面本身。
   * 列表分页 ?page=2+ 也应传这个值。
   */
  robots?: MaybeRefOrGetter<string | undefined>
  /**
   * og:type，公开内容详情页（视频、文章等）建议传 'article'，其余用默认 'website'。
   */
  ogType?: MaybeRefOrGetter<'website' | 'article' | 'profile' | undefined>
}

const DEFAULT_OG_IMAGE = '/og-default.png'

export function useSeo(options: SeoOptions = {}) {
  const url = useRequestURL()
  const config = useRuntimeConfig()
  const siteSettings = useSiteSettings()
  const origin = computed(() => resolveSiteOrigin({
    configured: siteSettings.site.value.siteUrl?.trim() || config.public.siteUrl,
    requestUrl: url,
    dev: import.meta.dev
  }))

  const canonical = computed(() => resolveSiteUrl(origin.value, url.pathname))

  const description = computed(() => toValue(options.description) ?? '')
  const title = computed(() => {
    const v = toValue(options.title)
    return v ? v : undefined
  })
  const image = computed(() => {
    const raw = toValue(options.image) || siteSettings.site.value.ogImageUrl?.trim()
    if (!raw) return resolveSiteUrl(origin.value, DEFAULT_OG_IMAGE)
    // 外部内容图保留其 HTTPS 绝对地址；站内相对图统一挂到可信 origin。
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw
    return resolveSiteUrl(origin.value, raw)
  })

  useSeoMeta({
    description,
    ogDescription: description,
    twitterDescription: description,
    // Social-card titles intentionally exclude the global site-name title template.
    ogTitle: title,
    twitterTitle: title,
    ogType: () => toValue(options.ogType),
    ogUrl: canonical,
    ogImage: image,
    twitterImage: image,
    robots: () => toValue(options.robots)
  })

  useHead({
    title,
    link: () => [
      { rel: 'canonical', href: canonical.value }
    ]
  })
}
