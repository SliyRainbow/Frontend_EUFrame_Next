// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { themeColors } from '../../app/features/theme/model/palette'

type Rgb = readonly [number, number, number]
type Rgba = readonly [number, number, number, number]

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

function parseRgbAlpha(value: string): Rgba {
  const match = /^rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*\/\s*([\d.]+)\s*\)$/i.exec(value.trim())
  if (!match) {
    throw new Error(`Unsupported rgb()/alpha format: ${value}`)
  }
  return [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    Number(match[4])
  ]
}

function compositeOver(fg: Rgba, bg: Rgb): Rgb {
  const alpha = fg[3]
  const inv = 1 - alpha
  return [
    Math.round(fg[0] * alpha + bg[0] * inv),
    Math.round(fg[1] * alpha + bg[1] * inv),
    Math.round(fg[2] * alpha + bg[2] * inv)
  ]
}

function relativeLuminance([r, g, b]: Rgb): number {
  const [rl, gl, bl] = [r, g, b].map((channel) => {
    const srgb = channel / 255
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
  })
  return rl! * 0.2126 + gl! * 0.7152 + bl! * 0.722
}

function contrastRatio(fg: Rgb, bg: Rgb): number {
  const l1 = relativeLuminance(fg)
  const l2 = relativeLuminance(bg)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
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

function readRepoFile(relativePath: string): string {
  return readFileSync(resolve(process.cwd(), relativePath), 'utf8')
}

describe('dark-scrim and accessible muted-text tokens', () => {
  const mainCss = readRepoFile('app/assets/css/main.css')
  const light = extractCssBlockTokens(mainCss, ':root')
  const dark = extractCssBlockTokens(mainCss, '.dark')

  it('defines theme-invariant dark-scrim and accessible muted-text tokens in both :root and .dark', () => {
    const expectedTokens: Record<string, string> = {
      '--ef-scrim-surface': '#0f0d13',
      '--ef-scrim-overlay': 'rgb(15 13 19 / 0.85)',
      '--ef-scrim-hover': 'rgb(15 13 19 / 0.60)',
      '--ef-on-scrim': '#ffffff',
      '--ef-on-scrim-muted': 'rgb(255 255 255 / 0.85)',
      '--ef-text-muted': 'var(--md-sys-color-on-surface-variant)',
      '--ef-text-placeholder': 'color-mix(in srgb, var(--md-sys-color-on-surface-variant) 85%, transparent)'
    }

    for (const [token, value] of Object.entries(expectedTokens)) {
      expect(light[token], `:root ${token}`).toBe(value)
      expect(dark[token], `.dark ${token}`).toBe(value)
    }
  })

  it('guards unprefixed .bg-slate-950 and .bg-slate-900 in .dark against inverting to #e6e0e9', () => {
    expect(mainCss).toMatch(/\.dark\s+\.bg-slate-950,\s*\n\.dark\s+\.dark\\:bg-slate-950\s*\{\s*background-color:\s*var\(--md-sys-color-surface-container-lowest\)\s*!important;\s*\}/)
    expect(mainCss).toMatch(/\.dark\s+\.bg-slate-900,\s*\n\.dark\s+\.dark\\:bg-slate-900\s*\{\s*background-color:\s*var\(--md-sys-color-surface-container-low\)\s*!important;\s*\}/)

    const white = parseHex('#ffffff')
    const darkLowest = parseHex(dark['--md-sys-color-surface-container-lowest']!)
    const darkLow = parseHex(dark['--md-sys-color-surface-container-low']!)
    expect(contrastRatio(white, darkLowest)).toBeGreaterThanOrEqual(19.0)
    expect(contrastRatio(white, darkLow)).toBeGreaterThanOrEqual(17.0)
  })

  it('achieves required WCAG 2.2 SC 1.4.3 contrast ratios on dark-scrim media surfaces and overlays', () => {
    const scrimSurface = parseHex(dark['--ef-scrim-surface']!)
    const onScrim = parseHex(dark['--ef-on-scrim']!)
    const scrimOverlay = parseRgbAlpha(dark['--ef-scrim-overlay']!)
    const onScrimMuted = parseRgbAlpha(dark['--ef-on-scrim-muted']!)
    const sky300 = parseHex('#7dd3fc')
    const worstCaseWhiteFrame = parseHex('#ffffff')

    // VideoPlayerPanel shell
    expect(contrastRatio(onScrim, scrimSurface)).toBeGreaterThanOrEqual(19.3)

    // Resume pill over worst-case pure white video frame
    const pillBgOverWhite = compositeOver(scrimOverlay, worstCaseWhiteFrame)
    const dismissFgOverPill = compositeOver(onScrimMuted, pillBgOverWhite)
    expect(contrastRatio(onScrim, pillBgOverWhite)).toBeGreaterThanOrEqual(12.8)
    expect(contrastRatio(sky300, pillBgOverWhite)).toBeGreaterThanOrEqual(7.7)
    expect(contrastRatio(dismissFgOverPill, pillBgOverWhite)).toBeGreaterThanOrEqual(9.7)
  })

  it('achieves >= 5.0:1 for --ef-text-placeholder and >= 7.2:1 for --ef-text-muted across light and dark surface containers', () => {
    const lightSurfaces = [
      ['surface-container-lowest', light['--md-sys-color-surface-container-lowest']!, 6.0],
      ['surface-container-low', light['--md-sys-color-surface-container-low']!, 5.6],
      ['surface-container-high', light['--md-sys-color-surface-container-high']!, 5.2],
      ['surface-container-highest', light['--md-sys-color-surface-container-highest']!, 5.0]
    ] as const

    const lightVariant = parseHex(light['--md-sys-color-on-surface-variant']!)
    for (const [name, hex, minPlaceholder] of lightSurfaces) {
      const bg = parseHex(hex)
      const placeholderFg = compositeOver([lightVariant[0], lightVariant[1], lightVariant[2], 0.85], bg)
      expect(contrastRatio(placeholderFg, bg), `light placeholder on ${name}`).toBeGreaterThanOrEqual(minPlaceholder)
      expect(contrastRatio(lightVariant, bg), `light muted text on ${name}`).toBeGreaterThanOrEqual(7.2)
    }

    const darkSurfaces = [
      ['surface-container-lowest', dark['--md-sys-color-surface-container-lowest']!],
      ['surface-container-low', dark['--md-sys-color-surface-container-low']!],
      ['surface-container-high', dark['--md-sys-color-surface-container-high']!],
      ['surface-container-highest', dark['--md-sys-color-surface-container-highest']!]
    ] as const

    const darkVariant = parseHex(dark['--md-sys-color-on-surface-variant']!)
    for (const [name, hex] of darkSurfaces) {
      const bg = parseHex(hex)
      const placeholderFg = compositeOver([darkVariant[0], darkVariant[1], darkVariant[2], 0.85], bg)
      expect(contrastRatio(placeholderFg, bg), `dark placeholder on ${name}`).toBeGreaterThanOrEqual(5.6)
      expect(contrastRatio(darkVariant, bg), `dark muted text on ${name}`).toBeGreaterThanOrEqual(7.2)
    }
  })

  it('preserves >= 4.5:1 contrast for --ef-text-placeholder and --ef-text-muted across custom MD3 theme seeds', () => {
    const seeds = ['#008577', '#2563eb', '#e11d48', '#d97706', '#7c3aed']
    const contrasts = ['STANDARD', 'MEDIUM', 'HIGH'] as const

    for (const primary of seeds) {
      for (const contrast of contrasts) {
        const colors = themeColors({ primary, secondary: null, tertiary: null, neutral: null, contrast })!
        for (const mode of ['light', 'dark'] as const) {
          const variant = parseHex(colors[mode]['on-surface-variant']!)
          const highestBg = parseHex(colors[mode]['surface-container-highest']!)
          const placeholderFg = compositeOver([variant[0], variant[1], variant[2], 0.85], highestBg)
          expect(contrastRatio(variant, highestBg), `${primary} ${contrast} ${mode} muted`).toBeGreaterThanOrEqual(4.5)
          expect(contrastRatio(placeholderFg, highestBg), `${primary} ${contrast} ${mode} placeholder`).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })

  it('migrates media, hero, outline-text, placeholder, and metadata components to semantic tokens', () => {
    const videoPlayer = readRepoFile('app/components/content/detail/VideoPlayerPanel.vue')
    expect(videoPlayer).toContain('bg-[var(--ef-scrim-surface)] text-[var(--ef-on-scrim)]')
    expect(videoPlayer).toContain('bg-[var(--ef-scrim-overlay)]')
    expect(videoPlayer).toContain('text-[var(--ef-on-scrim-muted)]')
    expect(videoPlayer).not.toContain('bg-slate-950')

    const accountHero = readRepoFile('app/components/account/AccountHero.vue')
    expect(accountHero).toContain('group-hover:bg-[var(--ef-scrim-hover)]')
    expect(accountHero).toContain('group-focus-visible:bg-[var(--ef-scrim-hover)]')
    expect(accountHero).not.toContain('bg-slate-950')

    const homePage = readRepoFile('app/pages/index.vue')
    expect(homePage).toContain('bg-[var(--ef-scrim-surface)] px-4 text-[var(--ef-on-scrim)]')
    expect(homePage).not.toMatch(/data-testid="home-hero"[\s\S]*?bg-slate-900/)

    const outlineTextFiles = [
      'app/components/auth/AuthPanel.vue',
      'app/components/system/SiteMaintenanceState.vue',
      'app/components/forum/ForumBreadcrumb.vue',
      'app/components/admin/comments/AdminCommentsPanel.vue',
      'app/components/admin/comments/AdminCommerceEvaluationsPanel.vue',
      'app/components/admin/comments/AdminForumRepliesPanel.vue',
      'app/components/admin/content/AdminContentTaxonomy.vue',
      'app/components/admin/forum/AdminForumBoards.vue',
      'app/components/admin/review/ReviewInspectorPanel.vue'
    ]
    for (const file of outlineTextFiles) {
      expect(readRepoFile(file), `${file} uses --ef-text-muted`).toContain('--ef-text-muted')
    }

    // Hairlines / borders remain on --md-sys-color-outline-variant
    expect(readRepoFile('app/components/auth/AuthPanel.vue')).toContain('bg-[var(--md-sys-color-outline-variant)]')

    // Opacity-reduced placeholders and metadata migrated
    expect(readRepoFile('app/assets/css/ui-primitives.css')).toContain('color: var(--ef-text-placeholder);')
    expect(readRepoFile('app/assets/css/rich-text-blocks.css')).toContain('color: var(--ef-text-placeholder);')
    expect(readRepoFile('app/components/commerce/StorefrontCatalog.vue')).toContain('.storefront-price-range__input::placeholder { color: var(--ef-text-placeholder); opacity: 1; }')
    expect(readRepoFile('app/pages/search.vue')).toContain('placeholder:text-[var(--ef-text-placeholder)]')
    expect(readRepoFile('app/components/commerce/OrderTimeline.vue')).toContain('text-[var(--ef-text-muted)]')
  })
})
