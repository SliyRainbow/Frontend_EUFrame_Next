/**
 * 主题配色：由几个种子色推出整套 Material 3 色彩角色，浅色、深色各一份。
 *
 * <p>与 M3 的 tonal palette 同理：从种子色取色相（与彩度），各个角色按固定色调（CIELAB 的 L*）取色。
 * 色调决定明暗与对比度，所以不论种子是什么颜色，主色与其上文字、底色与正文的对比度都与站点默认配色一样。
 * 色调与站点默认配色（assets/css/main.css）一一对应——默认的浅色主色是 30 而不是 M3 基线的 40，这里沿用。
 * 成功、警告、错误这些语义色不随主题变。</p>
 *
 * <p>只给主色时，辅助色、点缀色、底色都由主色推出（点缀色转 60°，与 M3 一致）；自己选了的就用它的色相与彩度，
 * 彩度各有上限，底色再鲜艳也只是「带一点颜色」。对比度调高时，文字、边框这些前景角色往远离底色的方向挪色调。</p>
 */
import { colorAt, hexToLch, type Lch } from '../../../utils/color'
import type { Contrast, ThemePalette } from './theme-settings'

type TonalPalette = 'primary' | 'secondary' | 'tertiary' | 'neutral' | 'neutralVariant'
type Role = readonly [token: string, palette: TonalPalette, tone: number]
type Mode = 'light' | 'dark'

const ROLES: Record<Mode, readonly Role[]> = {
  light: [
    ['primary', 'primary', 30], ['on-primary', 'primary', 100],
    ['primary-container', 'primary', 90], ['on-primary-container', 'primary', 10],
    ['secondary', 'secondary', 40], ['on-secondary', 'secondary', 100],
    ['secondary-container', 'secondary', 90], ['on-secondary-container', 'secondary', 10],
    ['tertiary', 'tertiary', 40], ['on-tertiary', 'tertiary', 100],
    ['tertiary-container', 'tertiary', 90], ['on-tertiary-container', 'tertiary', 10],
    ['surface', 'neutral', 98], ['on-surface', 'neutral', 10], ['on-surface-variant', 'neutralVariant', 30],
    ['outline', 'neutralVariant', 50], ['outline-variant', 'neutralVariant', 80],
    ['surface-container-lowest', 'neutral', 100], ['surface-container-low', 'neutral', 96],
    ['surface-container', 'neutral', 94], ['surface-container-high', 'neutral', 92],
    ['surface-container-highest', 'neutral', 90], ['surface-dim', 'neutral', 87], ['surface-bright', 'neutral', 98],
    ['inverse-surface', 'neutral', 20], ['inverse-on-surface', 'neutral', 95], ['inverse-primary', 'primary', 80]
  ],
  dark: [
    ['primary', 'primary', 80], ['on-primary', 'primary', 20],
    ['primary-container', 'primary', 30], ['on-primary-container', 'primary', 90],
    ['secondary', 'secondary', 80], ['on-secondary', 'secondary', 20],
    ['secondary-container', 'secondary', 30], ['on-secondary-container', 'secondary', 90],
    ['tertiary', 'tertiary', 80], ['on-tertiary', 'tertiary', 20],
    ['tertiary-container', 'tertiary', 30], ['on-tertiary-container', 'tertiary', 90],
    ['surface', 'neutral', 6], ['on-surface', 'neutral', 90], ['on-surface-variant', 'neutralVariant', 80],
    ['outline', 'neutralVariant', 60], ['outline-variant', 'neutralVariant', 30],
    ['surface-container-lowest', 'neutral', 4], ['surface-container-low', 'neutral', 10],
    ['surface-container', 'neutral', 12], ['surface-container-high', 'neutral', 17],
    ['surface-container-highest', 'neutral', 22], ['surface-dim', 'neutral', 6], ['surface-bright', 'neutral', 24],
    ['inverse-surface', 'neutral', 90], ['inverse-on-surface', 'neutral', 20], ['inverse-primary', 'primary', 40]
  ]
}

/**
 * 对比度调高时改用的色调：浅色模式里前景往暗处挪、深色模式里往亮处挪，底色不动。
 * 没列出的角色沿用标准色调。
 */
const CONTRAST_TONES: Record<Exclude<Contrast, 'STANDARD'>, Record<Mode, Readonly<Record<string, number>>>> = {
  MEDIUM: {
    light: {
      'primary': 25, 'secondary': 32, 'tertiary': 32, 'on-surface': 6, 'on-surface-variant': 22,
      'outline': 40, 'outline-variant': 70,
      'on-primary-container': 6, 'on-secondary-container': 6, 'on-tertiary-container': 6
    },
    dark: {
      'primary': 85, 'secondary': 85, 'tertiary': 85, 'on-surface': 94, 'on-surface-variant': 86,
      'outline': 70, 'outline-variant': 40,
      'on-primary-container': 95, 'on-secondary-container': 95, 'on-tertiary-container': 95
    }
  },
  HIGH: {
    light: {
      'primary': 20, 'secondary': 22, 'tertiary': 22, 'on-surface': 0, 'on-surface-variant': 12,
      'outline': 28, 'outline-variant': 55,
      'on-primary-container': 0, 'on-secondary-container': 0, 'on-tertiary-container': 0
    },
    dark: {
      'primary': 90, 'secondary': 90, 'tertiary': 90, 'on-surface': 100, 'on-surface-variant': 94,
      'outline': 82, 'outline-variant': 55,
      'on-primary-container': 100, 'on-secondary-container': 100, 'on-tertiary-container': 100
    }
  }
}

/** 各调色板由主色推出时：相对主色的色相偏移、彩度比例与上限（LCh 彩度）。 */
const DERIVED: Record<TonalPalette, { hueShift: number; chromaRatio: number; chromaCap: number }> = {
  primary: { hueShift: 0, chromaRatio: 1, chromaCap: 52 },
  secondary: { hueShift: 0, chromaRatio: 1 / 3, chromaCap: 16 },
  tertiary: { hueShift: 60, chromaRatio: 1 / 2, chromaCap: 24 },
  neutral: { hueShift: 0, chromaRatio: 1 / 8, chromaCap: 4 },
  neutralVariant: { hueShift: 0, chromaRatio: 1 / 5, chromaCap: 8 }
}

/** 自己选了种子色时的彩度上限：辅助色、点缀色保留个性，底色只带一点颜色。 */
const CHOSEN_CHROMA_CAP: Record<Exclude<TonalPalette, 'primary'>, number> = {
  secondary: 40,
  tertiary: 48,
  neutral: 10,
  neutralVariant: 16
}

export interface ThemeColors {
  /** token 名（不带 --md-sys-color- 前缀）→ #rrggbb */
  light: Record<string, string>
  dark: Record<string, string>
}

/** 由配色推出浅色、深色两套角色色；主色不是 #rrggbb 时为 null。 */
export function themeColors(palette: ThemePalette): ThemeColors | null {
  const primary = hexToLch(palette.primary)
  if (!primary) return null
  const neutral = palette.neutral ? hexToLch(palette.neutral) : null
  const sources: Record<TonalPalette, { hue: number; chroma: number }> = {
    primary: derived(primary, 'primary'),
    secondary: chosen(palette.secondary, 'secondary') ?? derived(primary, 'secondary'),
    tertiary: chosen(palette.tertiary, 'tertiary') ?? derived(primary, 'tertiary'),
    neutral: neutral ? { hue: neutral.h, chroma: Math.min(neutral.c, CHOSEN_CHROMA_CAP.neutral) } : derived(primary, 'neutral'),
    neutralVariant: neutral
      ? { hue: neutral.h, chroma: Math.min(neutral.c, CHOSEN_CHROMA_CAP.neutralVariant) }
      : derived(primary, 'neutralVariant')
  }
  return {
    light: rolesFor('light', sources, palette.contrast),
    dark: rolesFor('dark', sources, palette.contrast)
  }
}

function derived(primary: Lch, palette: TonalPalette): { hue: number; chroma: number } {
  const shape = DERIVED[palette]
  return { hue: primary.h + shape.hueShift, chroma: Math.min(primary.c * shape.chromaRatio, shape.chromaCap) }
}

function chosen(seed: string | null, palette: 'secondary' | 'tertiary'): { hue: number; chroma: number } | null {
  const source = seed ? hexToLch(seed) : null
  return source ? { hue: source.h, chroma: Math.min(source.c, CHOSEN_CHROMA_CAP[palette]) } : null
}

function rolesFor(mode: Mode, sources: Record<TonalPalette, { hue: number; chroma: number }>, contrast: Contrast): Record<string, string> {
  const shifted = contrast === 'STANDARD' ? {} : CONTRAST_TONES[contrast][mode]
  const colors: Record<string, string> = {}
  for (const [token, palette, tone] of ROLES[mode]) {
    const source = sources[palette]
    colors[token] = colorAt(shifted[token] ?? tone, source.chroma, source.hue)
  }
  return colors
}
