/**
 * 把主题变成页面样式：一段只给 CSS 变量赋值的样式表，外加 &lt;html&gt; 上的一个背景标记。
 *
 * <p>页面结构上的规则（整站背景画在哪、哪些面板变半透明）写在 assets/css/main.css 里，按
 * {@code data-site-background} 标记生效；这里只算变量的值。拼进样式的只有：校验过的 #rrggbb、整数、
 * 这里写死的字体与形状、过了 isThemeImageUrl 的图片地址（不含引号、括号、空白、反斜杠、尖括号），
 * 以及编码过的 data: 图案——用户的输入改不了样式表的结构。</p>
 *
 * <p>与站点默认相同的部分不写，什么都没改的主题样式表为空。</p>
 */
import { isHexColor } from '../../../utils/color'
import { themeColors, type ThemeColors } from './theme-palette'
import { patternLayer } from './theme-patterns'
import {
  isThemeImageUrl,
  type BackgroundImage,
  type Corners,
  type ThemeBackground,
  type ThemeFont,
  type ThemeSettings
} from './theme-settings'

export interface ThemeStyle {
  /** 样式表；为空表示与站点默认一样 */
  css: string
  /** &lt;html data-site-background&gt; 的值；没有整站背景为空 */
  siteBackground: string | null
}

/** 站点默认的主色（与 main.css 一致）：没设配色时，图案用它着色。 */
const SITE_PRIMARY = { light: '#4f378b', dark: '#d0bcff' } as const

/** 系统字体：只用本机装着的，不下载任何字体文件。 */
const FONT_STACKS: Record<Exclude<ThemeFont, 'DEFAULT'>, string> = {
  SYSTEM: 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif',
  SERIF: '"Noto Serif SC", "Source Han Serif SC", "Songti SC", STSong, SimSun, serif',
  KAI: '"Kaiti SC", STKaiti, KaiTi, "AR PL UKai CN", serif',
  ROUNDED: '"Yuanti SC", YouYuan, "Hiragino Maru Gothic ProN", "Arial Rounded MT Bold", sans-serif',
  MONO: 'ui-monospace, "Cascadia Mono", "Sarasa Mono SC", Consolas, "Courier New", monospace'
}

/** 圆角倍数：标准为 1，直角为 0。 */
const CORNER_FACTORS: Record<Corners, number> = { SQUARE: 0, SMALL: 0.5, MEDIUM: 1, LARGE: 1.5 }

/**
 * 跟着圆角倍数缩放的形状变量与标准值：Tailwind 的 rounded-*（rem，随界面大小一起缩放）、
 * 站内卡片的圆角令牌，以及 MD3 / Material Web 的形状令牌。rounded-full 与 --md-sys-shape-full 不动。
 */
const SHAPE_TOKENS: readonly (readonly [token: string, value: number, unit: 'rem' | 'px'])[] = [
  ['--radius-xs', 0.125, 'rem'], ['--radius-sm', 0.25, 'rem'], ['--radius-md', 0.375, 'rem'], ['--radius-lg', 0.5, 'rem'],
  ['--radius-xl', 0.75, 'rem'], ['--radius-2xl', 1, 'rem'], ['--radius-3xl', 1.5, 'rem'], ['--radius-4xl', 2, 'rem'],
  ['--ef-radius-1x', 0.5, 'rem'],
  ['--md-sys-shape-small', 8, 'px'], ['--md-sys-shape-medium', 12, 'px'], ['--md-sys-shape-large', 16, 'px'],
  ['--md-sys-shape-extra-large', 28, 'px'],
  ['--md-sys-shape-corner-extra-small', 4, 'px'], ['--md-sys-shape-corner-small', 8, 'px'],
  ['--md-sys-shape-corner-medium', 12, 'px'], ['--md-sys-shape-corner-large', 16, 'px'],
  ['--md-sys-shape-corner-extra-large', 28, 'px']
]

const IMAGE_POSITIONS: Record<BackgroundImage['position'], string> = { TOP: 'center top', CENTER: 'center', BOTTOM: 'center bottom' }

/** 这种字体实际用的字体栈；站点默认为 null。编辑器的字体示例也用它。 */
export function fontStack(font: ThemeFont): string | null {
  return font === 'DEFAULT' ? null : FONT_STACKS[font]
}

export function themeStyle(settings: ThemeSettings): ThemeStyle {
  const colors = settings.palette ? themeColors(settings.palette) : null
  const shared: string[] = [...shapeDeclarations(settings.corners)]
  const light: string[] = colors ? colorDeclarations(colors.light) : []
  const dark: string[] = colors ? colorDeclarations(colors.dark) : []
  const rules: string[] = []

  const stack = fontStack(settings.font)
  if (stack) {
    shared.push(`--md-ref-typeface-brand:${stack}`, `--md-ref-typeface-plain:${stack}`, `--font-sans:${stack}`)
    rules.push(`:root body{font-family:${stack}}`)
  }
  if (settings.scale !== 100) shared.push(`font-size:${settings.scale}%`)

  const siteBackground = backgroundDeclarations(settings.background, colors, shared, light, dark)

  const blocks = [
    light.length ? `:root:not(.dark){${light.join(';')}}` : '',
    dark.length ? `:root.dark{${dark.join(';')}}` : '',
    shared.length ? `:root:root{${shared.join(';')}}` : '',
    ...rules
  ]
  return { css: blocks.join(''), siteBackground }
}

function colorDeclarations(colors: Record<string, string>): string[] {
  return Object.entries(colors).map(([token, color]) => `--md-sys-color-${token}:${color}`)
}

function shapeDeclarations(corners: Corners): string[] {
  const factor = CORNER_FACTORS[corners]
  if (factor === 1) return []
  return SHAPE_TOKENS.map(([token, value, unit]) => `${token}:${Number((value * factor).toFixed(4))}${unit}`)
}

/**
 * 整站背景的变量：背景本身（图案按深浅两套主色各画一份）、虚化、页面与侧栏的半透明底色。
 * 返回 &lt;html&gt; 上的标记；纯色背景什么都不写。
 */
function backgroundDeclarations(
  background: ThemeBackground,
  colors: ThemeColors | null,
  shared: string[],
  light: string[],
  dark: string[]
): string | null {
  const surfaceShare = 100 - background.showThrough
  const veil = (role: string) => `color-mix(in srgb, var(--md-sys-color-${role}) ${surfaceShare}%, transparent)`

  switch (background.style) {
    case 'GRADIENT': {
      const gradient = background.gradient
      if (!gradient || !isHexColor(gradient.from) || !isHexColor(gradient.to)) return null
      shared.push(`--ef-site-background:linear-gradient(${gradient.angle}deg, ${gradient.from}, ${gradient.to})`)
      break
    }
    case 'PATTERN': {
      if (!background.pattern) return null
      const lightLayer = patternLayer(background.pattern, colors?.light.primary ?? SITE_PRIMARY.light, 'light')
      const darkLayer = patternLayer(background.pattern, colors?.dark.primary ?? SITE_PRIMARY.dark, 'dark')
      light.push(`--ef-site-background:${lightLayer}, var(--md-sys-color-surface)`)
      dark.push(`--ef-site-background:${darkLayer}, var(--md-sys-color-surface)`)
      break
    }
    case 'IMAGE': {
      const image = background.image
      if (!image || !isThemeImageUrl(image.url)) return null
      shared.push(`--ef-site-background:url("${image.url}") ${imagePlacement(image)}, var(--md-sys-color-surface)`)
      break
    }
    default:
      return null
  }
  shared.push(
    `--ef-site-background-blur:${background.blur}px`,
    `--ef-site-veil:${veil('surface')}`,
    `--ef-site-veil-low:${veil('surface-container-low')}`
  )
  return background.style.toLowerCase()
}

function imagePlacement(image: BackgroundImage): string {
  const position = IMAGE_POSITIONS[image.position]
  if (image.fit === 'TILE') return `${position}/auto repeat`
  return `${position}/${image.fit === 'CONTAIN' ? 'contain' : 'cover'} no-repeat`
}
