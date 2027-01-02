/**
 * i18n 主配置。
 *
 * fallbackLocale 用映射形式：当浏览器把 navigator.language 报成 short code（'zh' / 'en'）时，
 * vue-i18n 会按映射跳到完整 code，避免在 messages 里再写一份别名。
 * 全局兜底 'zh-CN'，保证任何未识别 locale 都有可用文案。
 * 语言包由 nuxt.config.ts 的 langDir + locales[].file 按需懒加载，不在此处静态导入。
 */
export default defineI18nConfig(() => ({
  legacy: false,
  locale: 'zh-CN',
  fallbackLocale: {
    zh: ['zh-CN'],
    en: ['en-US'],
    default: ['zh-CN']
  }
}))
