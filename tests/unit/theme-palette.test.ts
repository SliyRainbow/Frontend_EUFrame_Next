/**
 * 主题配色：不论种子是什么颜色，推出来的整套角色色都合法、对比度与默认配色同级——主色上的字、底色上的正文
 * 永远看得清；自己选的辅助色、点缀色、底色倾向各按自己的色相走；对比度调高只会更清楚。
 * 头衔徽章按同一套色调取前景与底色，也一样看得清。
 */
import { toneOf } from '../../app/utils/color'
import { themeColors } from '../../app/features/theme/model/theme-palette'
import type { Contrast, ThemePalette } from '../../app/features/theme/model/theme-settings'

/** 独立计算生成配色的 WCAG 对比度，避免以配色实现自身作为测试预期。 */
function contrastRatio(foreground: string, background: string): number {
  function luminance(hex: string): number {
    const channels = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex)
    if (!channels) throw new Error(`Invalid generated color: ${hex}`)
    const [r, g, b] = channels.slice(1).map(channel => {
      const value = Number.parseInt(channel, 16) / 255
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    }) as [number, number, number]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const first = luminance(foreground)
  const second = luminance(background)
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}

const SEEDS = ['#6750a4', '#e53935', '#fdd835', '#00897b', '#1565c0', '#808080', '#000000', '#ffffff', '#ff00ff']
const HEX = /^#[0-9a-f]{6}$/

function palette(primary: string, extra: Partial<ThemePalette> = {}): ThemePalette {
  return { primary, secondary: null, tertiary: null, neutral: null, contrast: 'STANDARD', ...extra }
}

function hue(hex: string): [number, number, number] {
  return [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16)) as [number, number, number]
}

describe('theme palette', () => {
  it.each(SEEDS)('derives every role as a hex color for %s', (seed) => {
    const colors = themeColors(palette(seed))!
    for (const mode of ['light', 'dark'] as const) {
      expect(Object.keys(colors[mode])).toHaveLength(27)
      for (const color of Object.values(colors[mode])) expect(color).toMatch(HEX)
    }
  })

  it.each(SEEDS)('keeps text readable on %s in both modes', (seed) => {
    const { light, dark } = themeColors(palette(seed))!
    for (const scheme of [light, dark]) {
      expect(contrastRatio(scheme['on-primary']!, scheme.primary!)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(scheme['on-primary-container']!, scheme['primary-container']!)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(scheme['on-secondary-container']!, scheme['secondary-container']!)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(scheme['on-surface']!, scheme.surface!)).toBeGreaterThanOrEqual(7)
      expect(contrastRatio(scheme['on-surface-variant']!, scheme['surface-container-high']!)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('follows the seed hue: a red seed gives a red primary, a gray seed a gray one', () => {
    const [r, g, b] = hue(themeColors(palette('#e53935'))!.light.primary!)
    expect(r).toBeGreaterThan(g + 40)
    expect(r).toBeGreaterThan(b + 40)

    const channels = hue(themeColors(palette('#808080'))!.light.primary!)
    expect(Math.max(...channels) - Math.min(...channels)).toBeLessThanOrEqual(6)
  })

  it('uses the colors chosen for the accent and the surfaces instead of deriving them', () => {
    const derived = themeColors(palette('#1565c0'))!
    const chosen = themeColors(palette('#1565c0', { tertiary: '#e53935', neutral: '#2e7d32' }))!

    const [r, g, b] = hue(chosen.light.tertiary!)
    expect(r).toBeGreaterThan(g + 40)
    expect(r).toBeGreaterThan(b + 40)
    expect(chosen.light.tertiary).not.toBe(derived.light.tertiary)
    // 底色只带一点颜色：仍是浅色，正文对比度不变
    expect(chosen.light.surface).not.toBe(derived.light.surface)
    expect(contrastRatio(chosen.light['on-surface']!, chosen.light.surface!)).toBeGreaterThanOrEqual(7)
  })

  it('only ever raises contrast when asked for more', () => {
    const levels: Contrast[] = ['STANDARD', 'MEDIUM', 'HIGH']
    for (const seed of SEEDS) {
      for (const mode of ['light', 'dark'] as const) {
        const ratios = levels.map((contrast) => {
          const colors = themeColors(palette(seed, { contrast }))![mode]
          return [
            contrastRatio(colors['on-surface-variant']!, colors.surface!),
            contrastRatio(colors.outline!, colors.surface!),
            contrastRatio(colors['on-primary']!, colors.primary!)
          ]
        })
        for (let index = 0; index < 3; index++) {
          expect(ratios[1]![index]!).toBeGreaterThanOrEqual(ratios[0]![index]! - 0.01)
          expect(ratios[2]![index]!).toBeGreaterThan(ratios[1]![index]!)
        }
      }
    }
  })

  it('derives nothing from a seed that is not #rrggbb', () => {
    for (const seed of ['', 'red', '#fff', '#12345g', 'expression(alert(1))', '#123456;}body{']) {
      expect(themeColors(palette(seed))).toBeNull()
    }
  })

  it('gives a title badge readable colors for any title color', () => {
    for (const seed of SEEDS) {
      expect(contrastRatio(toneOf(seed, 35)!, toneOf(seed, 93, 20)!)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(toneOf(seed, 85)!, toneOf(seed, 25, 24)!)).toBeGreaterThanOrEqual(4.5)
    }
  })
})
