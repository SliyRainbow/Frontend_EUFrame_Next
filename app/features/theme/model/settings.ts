/**
 * 用户自己做的主题：整站的外观，加上自己的侧栏、顶栏与首页布局。只对本人生效，别人看到的仍是站点默认。
 *
 * <p>主题只由选项与有界的数值组成，没有任何代码：颜色只认 #rrggbb，图片只认上传接口给出的地址形态，
 * 文字只当文字显示，布局条目是这里认得的小写标识，快捷入口只能是站内路径。样式由 theme-style 按这些值生成。
 * 规则与后端 {@code com.eypasoft.euframe.user.theme.domain} 一致，后端是准绳；这里再按同一口径把关，
 * 是因为设置会从接口、导入的文件里来，进页面之前每一项都要过一遍。</p>
 */
import { isHexColor } from '../../../utils/color'

export type Contrast = 'STANDARD' | 'MEDIUM' | 'HIGH'
export type Corners = 'SQUARE' | 'SMALL' | 'MEDIUM' | 'LARGE'
export type ThemeFont = 'DEFAULT' | 'SYSTEM' | 'SERIF' | 'KAI' | 'ROUNDED' | 'MONO'
export type BackgroundStyle = 'PLAIN' | 'GRADIENT' | 'PATTERN' | 'IMAGE'
export type BackgroundPattern = 'DOTS' | 'GRID' | 'DIAGONAL' | 'WAVES' | 'HEXAGONS' | 'STARS' | 'HEARTS' | 'CLOUDS'
export type ImageFit = 'COVER' | 'CONTAIN' | 'TILE'
export type ImagePosition = 'TOP' | 'CENTER' | 'BOTTOM'
export type HeroDisplay = 'STANDARD' | 'COMPACT' | 'HIDDEN'

export const CONTRASTS: readonly Contrast[] = ['STANDARD', 'MEDIUM', 'HIGH']
export const CORNERS: readonly Corners[] = ['SQUARE', 'SMALL', 'MEDIUM', 'LARGE']
export const THEME_FONTS: readonly ThemeFont[] = ['DEFAULT', 'SYSTEM', 'SERIF', 'KAI', 'ROUNDED', 'MONO']
export const BACKGROUND_STYLES: readonly BackgroundStyle[] = ['PLAIN', 'GRADIENT', 'PATTERN', 'IMAGE']
export const BACKGROUND_PATTERNS: readonly BackgroundPattern[] =
  ['DOTS', 'GRID', 'DIAGONAL', 'WAVES', 'HEXAGONS', 'STARS', 'HEARTS', 'CLOUDS']
export const IMAGE_FITS: readonly ImageFit[] = ['COVER', 'CONTAIN', 'TILE']
export const IMAGE_POSITIONS: readonly ImagePosition[] = ['TOP', 'CENTER', 'BOTTOM']
export const HERO_DISPLAYS: readonly HeroDisplay[] = ['STANDARD', 'COMPACT', 'HIDDEN']

/** 设置文档的格式版本，与后端 ThemeSettings.SCHEMA_VERSION 一致。 */
export const THEME_SCHEMA_VERSION = 1

/** 有界数值的范围；步长与默认值与后端一致。 */
export const SCALE_RANGE = { min: 90, max: 120, step: 5, fallback: 100 } as const
export const SHOW_THROUGH_RANGE = { min: 0, max: 60, step: 5, fallback: 30 } as const
export const BLUR_RANGE = { min: 0, max: 24, step: 2, fallback: 0 } as const
export const ANGLE_RANGE = { min: 0, max: 359, step: 15, fallback: 135 } as const
export const COLUMNS_RANGE = { min: 3, max: 5, step: 1, fallback: 4 } as const

export const HERO_TITLE_MAX_LENGTH = 24
export const HERO_SUBTITLE_MAX_LENGTH = 48
export const SHORTCUT_LABEL_MAX_LENGTH = 12
export const SHORTCUT_PATH_MAX_LENGTH = 200
export const MAX_SHORTCUTS = 8
const MAX_LAYOUT_KEYS = { sidebar: 32, topbar: 16, feeds: 8 } as const
const IMAGE_URL_MAX_LENGTH = 500

export interface ThemePalette {
  primary: string
  /** 空则由主色推出 */
  secondary: string | null
  tertiary: string | null
  /** 底色倾向；空则由主色推出 */
  neutral: string | null
  contrast: Contrast
}

export interface BackgroundGradient {
  from: string
  to: string
  /** 方向，度（0 为自下而上，顺时针） */
  angle: number
}

export interface BackgroundImage {
  url: string
  fit: ImageFit
  position: ImagePosition
}

export interface ThemeBackground {
  style: BackgroundStyle
  pattern: BackgroundPattern | null
  gradient: BackgroundGradient | null
  image: BackgroundImage | null
  /** 背景透出多少，百分比 */
  showThrough: number
  /** 背景虚化，像素 */
  blur: number
}

export interface SidebarShortcut {
  label: string
  path: string
  /** 图标标识（见 theme-layout 的 SHORTCUT_ICONS）；空为默认图标 */
  icon: string | null
}

export interface SidebarLayout {
  /** 入口的先后；没写进来的按站点默认的先后排在后面 */
  order: string[]
  hidden: string[]
  /** 进站时侧栏收起 */
  collapsed: boolean
  shortcuts: SidebarShortcut[]
}

export interface TopbarLayout {
  hidden: string[]
}

export interface HomeHero {
  display: HeroDisplay
  /** 空为站点默认的横幅图 */
  image: string | null
  title: string | null
  subtitle: string | null
}

export interface HomeFeeds {
  order: string[]
  hidden: string[]
  /** 进首页先看哪个频道；空为第一个看得见的 */
  initial: string | null
}

export interface HomeLayout {
  hero: HomeHero
  feeds: HomeFeeds
  /** 宽屏上瀑布流每行几列 */
  columns: number
}

export interface ThemeSettings {
  /** 空为站点默认配色 */
  palette: ThemePalette | null
  corners: Corners
  font: ThemeFont
  /** 界面大小，百分比 */
  scale: number
  background: ThemeBackground
  sidebar: SidebarLayout
  topbar: TopbarLayout
  home: HomeLayout
}

/** 站点默认的样子：每次给一份新的，编辑器拿去改不会碰到别人手里的那份。 */
export function defaultThemeSettings(): ThemeSettings {
  return {
    palette: null,
    corners: 'MEDIUM',
    font: 'DEFAULT',
    scale: SCALE_RANGE.fallback,
    background: { style: 'PLAIN', pattern: null, gradient: null, image: null, showThrough: SHOW_THROUGH_RANGE.fallback, blur: BLUR_RANGE.fallback },
    sidebar: { order: [], hidden: [], collapsed: false, shortcuts: [] },
    topbar: { hidden: [] },
    home: {
      hero: { display: 'STANDARD', image: null, title: null, subtitle: null },
      feeds: { order: [], hidden: [], initial: null },
      columns: COLUMNS_RANGE.fallback
    }
  }
}

/**
 * 把任意来源的设置收成合法的一份：每一项单独把关，不合规的那一项回落到默认值，别的照用——
 * 一条脏数据只会让那一项失效，不会让整个主题失效，更不会把非法值带进样式或链接。
 */
export function normalizeThemeSettings(raw: unknown): ThemeSettings {
  const source = record(raw)
  const fallback = defaultThemeSettings()
  return {
    palette: normalizePalette(source.palette),
    corners: oneOf(source.corners, CORNERS, fallback.corners),
    font: oneOf(source.font, THEME_FONTS, fallback.font),
    scale: steppedNumber(source.scale, SCALE_RANGE),
    background: normalizeBackground(source.background),
    sidebar: normalizeSidebar(source.sidebar),
    topbar: { hidden: layoutKeys(record(source.topbar).hidden, MAX_LAYOUT_KEYS.topbar) },
    home: normalizeHome(source.home)
  }
}

/** 主题图片地址校验：仅接受 https 绝对地址、站内规范媒体路径（/api/v1/media/{id}/content）或历史上传路径（/api/uploads/...），严禁可逃逸 url() 的特殊字符。 */
export function isThemeImageUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value || value.length > IMAGE_URL_MAX_LENGTH) return false
  if (/["'()\\\s<>]/.test(value)) return false
  if (value.startsWith('/')) {
    return /^\/api\/v1\/media\/[1-9]\d{0,17}\/content$/.test(value)
      || (/^\/api\/uploads\/[A-Za-z0-9._/-]+$/.test(value) && !value.includes('..'))
  }
  // 与后端同口径：区分大小写的 https://，主机之后必须跟路径（裸域名不是一张图）
  if (!/^https:\/\/[^/?#]+\//.test(value)) return false
  try {
    const url = new URL(value)
    return !url.username && !url.password
  } catch {
    return false
  }
}

/** 快捷入口的地址：以单个 / 开头的站内路径，只含路径、查询串、锚点里常见的字符。 */
export function isInternalPath(value: unknown): value is string {
  return typeof value === 'string'
    && value.length <= SHORTCUT_PATH_MAX_LENGTH
    && /^\/(?![/\\])[A-Za-z0-9\-._~%/?#=&+:@!,;]*$/.test(value)
}

/** 布局条目的标识：小写字母开头，只有小写字母、数字与连字符。 */
export function isLayoutKey(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(value)
}

/** 一行文字：去掉首尾空白，有控制字符或超长的不要。 */
export function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (!text || [...text].length > maxLength || /\p{Cc}/u.test(text)) return null
  return text
}

/** 快捷入口哪里填得不对：名字（空、太长、有换行）还是地址（不是站内路径）；都对为 null。 */
export function shortcutProblem(shortcut: SidebarShortcut): 'label' | 'path' | null {
  if (!cleanText(shortcut.label, SHORTCUT_LABEL_MAX_LENGTH)) return 'label'
  if (!isInternalPath(shortcut.path.trim())) return 'path'
  return null
}

function normalizePalette(raw: unknown): ThemePalette | null {
  const source = record(raw)
  if (!isHexColor(source.primary)) return null
  return {
    primary: source.primary.toLowerCase(),
    secondary: optionalColor(source.secondary),
    tertiary: optionalColor(source.tertiary),
    neutral: optionalColor(source.neutral),
    contrast: oneOf(source.contrast, CONTRASTS, 'STANDARD')
  }
}

function normalizeBackground(raw: unknown): ThemeBackground {
  const source = record(raw)
  const base = {
    showThrough: steppedNumber(source.showThrough, SHOW_THROUGH_RANGE, 1),
    blur: steppedNumber(source.blur, BLUR_RANGE, 1)
  }
  const plain: ThemeBackground = { style: 'PLAIN', pattern: null, gradient: null, image: null, ...base }
  switch (source.style) {
    case 'PATTERN': {
      const pattern = oneOf(source.pattern, BACKGROUND_PATTERNS, null)
      return pattern ? { ...plain, style: 'PATTERN', pattern } : plain
    }
    case 'GRADIENT': {
      const gradient = record(source.gradient)
      if (!isHexColor(gradient.from) || !isHexColor(gradient.to)) return plain
      return {
        ...plain,
        style: 'GRADIENT',
        gradient: { from: gradient.from.toLowerCase(), to: gradient.to.toLowerCase(), angle: steppedNumber(gradient.angle, ANGLE_RANGE, 1) }
      }
    }
    case 'IMAGE': {
      const image = record(source.image)
      if (!isThemeImageUrl(image.url)) return plain
      return {
        ...plain,
        style: 'IMAGE',
        image: { url: image.url, fit: oneOf(image.fit, IMAGE_FITS, 'COVER'), position: oneOf(image.position, IMAGE_POSITIONS, 'CENTER') }
      }
    }
    default:
      return plain
  }
}

function normalizeSidebar(raw: unknown): SidebarLayout {
  const source = record(raw)
  const shortcuts = Array.isArray(source.shortcuts) ? source.shortcuts : []
  return {
    order: layoutKeys(source.order, MAX_LAYOUT_KEYS.sidebar),
    hidden: layoutKeys(source.hidden, MAX_LAYOUT_KEYS.sidebar),
    collapsed: source.collapsed === true,
    shortcuts: shortcuts.slice(0, MAX_SHORTCUTS).flatMap((entry): SidebarShortcut[] => {
      const shortcut = record(entry)
      const label = cleanText(shortcut.label, SHORTCUT_LABEL_MAX_LENGTH)
      if (!label || !isInternalPath(shortcut.path)) return []
      return [{ label, path: shortcut.path, icon: isLayoutKey(shortcut.icon) ? shortcut.icon : null }]
    })
  }
}

function normalizeHome(raw: unknown): HomeLayout {
  const source = record(raw)
  const hero = record(source.hero)
  const feeds = record(source.feeds)
  return {
    hero: {
      display: oneOf(hero.display, HERO_DISPLAYS, 'STANDARD'),
      image: isThemeImageUrl(hero.image) ? hero.image : null,
      title: cleanText(hero.title, HERO_TITLE_MAX_LENGTH),
      subtitle: cleanText(hero.subtitle, HERO_SUBTITLE_MAX_LENGTH)
    },
    feeds: {
      order: layoutKeys(feeds.order, MAX_LAYOUT_KEYS.feeds),
      hidden: layoutKeys(feeds.hidden, MAX_LAYOUT_KEYS.feeds),
      initial: isLayoutKey(feeds.initial) ? feeds.initial : null
    },
    columns: steppedNumber(source.columns, COLUMNS_RANGE, 1)
  }
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function oneOf<T extends string, F extends T | null>(value: unknown, options: readonly T[], fallback: F): T | F {
  return typeof value === 'string' && (options as readonly string[]).includes(value) ? value as T : fallback
}

function optionalColor(value: unknown): string | null {
  return isHexColor(value) ? value.toLowerCase() : null
}

/** 范围内、合乎步长的整数，否则取默认值；step 默认用范围自带的（界面大小只能 5 的倍数）。 */
function steppedNumber(value: unknown, range: { min: number; max: number; step: number; fallback: number }, step = range.step): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < range.min || value > range.max) return range.fallback
  return (value - range.min) % step === 0 ? value : range.fallback
}

function layoutKeys(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter(isLayoutKey))].slice(0, max)
}
