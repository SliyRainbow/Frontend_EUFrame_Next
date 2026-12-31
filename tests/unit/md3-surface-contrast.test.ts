// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { themeColors } from '../../app/features/theme/model/palette'

type Rgb = readonly [number, number, number]

function parseHex(hex: string): Rgb {
  const clean = hex.trim().replace(/^#/, '')
  const full = clean.length === 3
    ? clean.split('').map(ch => ch + ch).join('')
    : clean
  return [
    Number.parseInt(full.slice(0, 2), 16),
    Number.parseInt(full.slice(2, 4), 16),
    Number.parseInt(full.slice(4, 6), 16)
  ]
}

function relativeLuminance([r, g, b]: Rgb): number {
  const [rl, gl, bl] = [r, g, b].map((channel) => {
    const srgb = channel / 255
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
  })
  return rl! * 0.2126 + gl! * 0.7152 + bl! * 0.0722
}

function contrastRatio(fg: Rgb, bg: Rgb): number {
  const l1 = relativeLuminance(fg)
  const l2 = relativeLuminance(bg)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

function mixSrgb(base: Rgb, overlay: Rgb, baseWeight: number): Rgb {
  const overlayWeight = 1 - baseWeight
  return [
    Math.round(base[0] * baseWeight + overlay[0] * overlayWeight),
    Math.round(base[1] * baseWeight + overlay[1] * overlayWeight),
    Math.round(base[2] * baseWeight + overlay[2] * overlayWeight)
  ]
}

function extractCssBlockTokens(css: string, selector: ':root' | '.dark'): Record<string, string> {
  const escaped = selector.replace('.', '\\.')
  const match = new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\n\\}`).exec(css)
  if (!match?.[1]) {
    throw new Error(`Could not find ${selector} block in main.css`)
  }
  const tokens: Record<string, string> = {}
  for (const [, name, value] of match[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    if (name && value) tokens[name.trim()] = value.trim()
  }
  return tokens
}

describe('MD3 semantic surface primitives contrast', () => {
  const mainCss = readFileSync(resolve(process.cwd(), 'app/assets/css/main.css'), 'utf8')
  const primitivesCss = readFileSync(resolve(process.cwd(), 'app/assets/css/ui-primitives.css'), 'utf8')

  it('keeps --color-white literal and defines paired MD3 surface primitives in ui-primitives.css', () => {
    expect(mainCss).toContain('--color-white: #fff;')
    expect(primitivesCss).toContain('.ui-surface--primary')
    expect(primitivesCss).toContain('background-color: var(--md-sys-color-primary);')
    expect(primitivesCss).toContain('color: var(--md-sys-color-on-primary);')
    expect(primitivesCss).toContain('.ui-surface--success')
    expect(primitivesCss).toContain('background-color: var(--md-custom-color-success);')
    expect(primitivesCss).toContain('color: var(--md-custom-color-on-success);')
    expect(primitivesCss).toContain('.ui-surface--error')
    expect(primitivesCss).toContain('background-color: var(--md-sys-color-error);')
    expect(primitivesCss).toContain('color: var(--md-sys-color-on-error);')
    expect(primitivesCss).toContain('.ui-hover-surface--error')
  })

  it('achieves >= 6.3:1 in light mode and >= 7.7:1 in dark mode for default primary, success, and error roles (and >= 4.5:1 on hover)', () => {
    const light = extractCssBlockTokens(mainCss, ':root')
    const dark = extractCssBlockTokens(mainCss, '.dark')

    const pairs = [
      ['primary', '--md-sys-color-primary', '--md-sys-color-on-primary'],
      ['success', '--md-custom-color-success', '--md-custom-color-on-success'],
      ['error', '--md-sys-color-error', '--md-sys-color-on-error']
    ] as const

    for (const [role, bgToken, fgToken] of pairs) {
      const lightBg = parseHex(light[bgToken]!)
      const lightFg = parseHex(light[fgToken]!)
      const darkBg = parseHex(dark[bgToken]!)
      const darkFg = parseHex(dark[fgToken]!)

      expect(contrastRatio(lightFg, lightBg), `${role} light rest`).toBeGreaterThanOrEqual(6.3)
      expect(contrastRatio(darkFg, darkBg), `${role} dark rest`).toBeGreaterThanOrEqual(7.7)

      const lightHoverBg = mixSrgb(lightBg, lightFg, 0.94)
      const darkHoverBg = mixSrgb(darkBg, darkFg, 0.94)
      expect(contrastRatio(lightFg, lightHoverBg), `${role} light hover`).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(darkFg, darkHoverBg), `${role} dark hover`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('preserves >= 4.5:1 contrast for primary surface across custom theme seeds and contrast levels', () => {
    const seeds = ['#008577', '#2563eb', '#e11d48', '#d97706', '#7c3aed']
    const contrasts = ['STANDARD', 'MEDIUM', 'HIGH'] as const

    for (const primary of seeds) {
      for (const contrast of contrasts) {
        const colors = themeColors({ primary, secondary: null, tertiary: null, neutral: null, contrast })!
        for (const mode of ['light', 'dark'] as const) {
          const bg = parseHex(colors[mode].primary!)
          const fg = parseHex(colors[mode]['on-primary']!)
          expect(contrastRatio(fg, bg), `${primary} ${contrast} ${mode} rest`).toBeGreaterThanOrEqual(4.5)
          expect(contrastRatio(fg, mixSrgb(bg, fg, 0.94)), `${primary} ${contrast} ${mode} hover`).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })
})
