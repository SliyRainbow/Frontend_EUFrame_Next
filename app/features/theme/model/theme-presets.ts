/**
 * 主题的起点：几套配好的外观（配色、字体、圆角、背景），套上之后再接着改。
 * 预设只换外观，不动自己排好的侧栏、顶栏与首页。
 */
import {
  ANGLE_RANGE,
  BLUR_RANGE,
  SHOW_THROUGH_RANGE,
  defaultThemeSettings,
  type ThemeBackground,
  type ThemePalette,
  type ThemeSettings
} from './theme-settings'

export interface ThemePreset {
  key: string
  look: Pick<ThemeSettings, 'palette' | 'corners' | 'font' | 'background'>
}

const PLAIN: ThemeBackground = defaultThemeSettings().background

function palette(primary: string, extra: Partial<ThemePalette> = {}): ThemePalette {
  return { primary, secondary: null, tertiary: null, neutral: null, contrast: 'STANDARD', ...extra }
}

function pattern(pattern: NonNullable<ThemeBackground['pattern']>): ThemeBackground {
  return { ...PLAIN, style: 'PATTERN', pattern, showThrough: SHOW_THROUGH_RANGE.fallback, blur: BLUR_RANGE.fallback }
}

function gradient(from: string, to: string, angle: number = ANGLE_RANGE.fallback): ThemeBackground {
  return { ...PLAIN, style: 'GRADIENT', gradient: { from, to, angle }, showThrough: 40, blur: BLUR_RANGE.fallback }
}

export const THEME_PRESETS: readonly ThemePreset[] = [
  { key: 'site', look: { palette: null, corners: 'MEDIUM', font: 'DEFAULT', background: PLAIN } },
  { key: 'bamboo', look: { palette: palette('#2e7d32'), corners: 'LARGE', font: 'DEFAULT', background: pattern('WAVES') } },
  { key: 'sakura', look: { palette: palette('#d81b60', { tertiary: '#8e24aa' }), corners: 'LARGE', font: 'ROUNDED', background: pattern('HEARTS') } },
  { key: 'ocean', look: { palette: palette('#0277bd'), corners: 'MEDIUM', font: 'SYSTEM', background: gradient('#e1f5fe', '#b2dfdb', 160) } },
  { key: 'sunset', look: { palette: palette('#ef6c00', { tertiary: '#c2185b' }), corners: 'MEDIUM', font: 'DEFAULT', background: gradient('#fff3e0', '#fce4ec') } },
  { key: 'starry', look: { palette: palette('#3949ab', { contrast: 'MEDIUM' }), corners: 'SMALL', font: 'SYSTEM', background: pattern('STARS') } },
  { key: 'paper', look: { palette: palette('#6d4c41', { neutral: '#a1887f' }), corners: 'SMALL', font: 'SERIF', background: PLAIN } }
]

/** 主色的快捷色板。 */
export const PALETTE_SEEDS: readonly string[] = [
  '#6750a4', '#3949ab', '#1565c0', '#0277bd', '#00897b', '#2e7d32',
  '#9e9d24', '#f9a825', '#ef6c00', '#d84315', '#d81b60', '#8e24aa',
  '#6d4c41', '#546e7a'
]

/** 把预设的外观套到一份设置上：布局（侧栏、顶栏、首页）与界面大小照旧。 */
export function applyPreset(settings: ThemeSettings, preset: ThemePreset): ThemeSettings {
  return { ...settings, ...structuredClone(preset.look) }
}
