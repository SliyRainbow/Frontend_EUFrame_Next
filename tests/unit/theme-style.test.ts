/**
 * 主题落到页面上的样式：只给 CSS 变量（与界面大小、正文字体）赋值，与站点默认相同的部分不写；
 * 配色浅深各一份，图案背景也浅深各画一份；有整站背景时给出 &lt;html&gt; 上的标记。
 * 输出里不会出现能改动样式表结构的字符——种子、地址都在进来之前校验过。
 */
import { themeStyle } from '../../app/features/theme/model/theme-style'
import { defaultThemeSettings, normalizeThemeSettings, type ThemeSettings } from '../../app/features/theme/model/theme-settings'

function settings(raw: Record<string, unknown>): ThemeSettings {
  return normalizeThemeSettings(raw)
}

describe('theme style', () => {
  it('writes nothing for the site default, layout-only themes included', () => {
    expect(themeStyle(defaultThemeSettings())).toEqual({ css: '', siteBackground: null })
    expect(themeStyle(settings({ sidebar: { hidden: ['market'] }, home: { columns: 6 } }))).toEqual({ css: '', siteBackground: null })
  })

  it('overrides the color roles, light on :root and dark on .dark', () => {
    const { css } = themeStyle(settings({ palette: { primary: '#1565c0' } }))

    expect(css).toMatch(/^:root:not\(\.dark\)\{--md-sys-color-primary:#[0-9a-f]{6};/)
    expect(css).toMatch(/:root\.dark\{--md-sys-color-primary:#[0-9a-f]{6};/)
    expect(css).not.toContain('success')
  })

  it('scales the shape tokens with the corners and leaves full rounding alone', () => {
    const square = themeStyle(settings({ corners: 'SQUARE' })).css
    expect(square).toContain('--radius-xl:0rem')
    expect(square).toContain('--md-sys-shape-extra-large:0px')
    expect(square).not.toContain('--md-sys-shape-full')

    const large = themeStyle(settings({ corners: 'LARGE' })).css
    expect(large).toContain('--radius-xl:1.125rem')
    expect(large).toContain('--md-sys-shape-corner-extra-large:42px')
  })

  it('sets the font stack for the page, Material Web and Tailwind, and the interface size', () => {
    const { css } = themeStyle(settings({ font: 'SERIF', scale: 110 }))

    expect(css).toContain('--md-ref-typeface-plain:"Noto Serif SC"')
    expect(css).toContain(':root body{font-family:"Noto Serif SC"')
    expect(css).toContain('font-size:110%')
  })

  it('paints a pattern in each mode with that mode\'s main color and marks the page', () => {
    const style = themeStyle(settings({ palette: { primary: '#2e7d32' }, background: { style: 'PATTERN', pattern: 'STARS', showThrough: 40, blur: 4 } }))

    expect(style.siteBackground).toBe('pattern')
    const light = /:root:not\(\.dark\)\{[^}]*--ef-site-background:url\("data:image\/svg\+xml,([^"]+)"\)/.exec(style.css)
    const dark = /:root\.dark\{[^}]*--ef-site-background:url\("data:image\/svg\+xml,([^"]+)"\)/.exec(style.css)
    expect(light?.[1]).toBeTruthy()
    expect(dark?.[1]).toBeTruthy()
    expect(light?.[1]).not.toBe(dark?.[1])
    expect(decodeURIComponent(light![1]!)).toMatch(/fill="#[0-9a-f]{6}"/)
    expect(style.css).toContain('--ef-site-background-blur:4px')
    expect(style.css).toContain('--ef-site-veil:color-mix(in srgb, var(--md-sys-color-surface) 60%, transparent)')
  })

  it('places an uploaded image as given and a gradient by its angle', () => {
    const image = themeStyle(settings({ background: { style: 'IMAGE', image: { url: '/api/uploads/themes/sky.jpg', fit: 'TILE', position: 'TOP' } } }))
    expect(image.siteBackground).toBe('image')
    expect(image.css).toContain('--ef-site-background:url("/api/uploads/themes/sky.jpg") center top/auto repeat, var(--md-sys-color-surface)')

    const gradient = themeStyle(settings({ background: { style: 'GRADIENT', gradient: { from: '#fff3e0', to: '#fce4ec', angle: 45 } } }))
    expect(gradient.siteBackground).toBe('gradient')
    expect(gradient.css).toContain('--ef-site-background:linear-gradient(45deg, #fff3e0, #fce4ec)')
  })

  it('never lets a value end the style sheet or open a new rule', () => {
    const everything = settings({
      palette: { primary: '#d81b60', secondary: '#5d4037', tertiary: '#8e24aa', neutral: '#eceff1', contrast: 'HIGH' },
      corners: 'SMALL', font: 'KAI', scale: 120,
      background: { style: 'IMAGE', image: { url: 'https://cdn.example.com/sky.jpg' } }
    })
    const { css } = themeStyle(everything)

    expect(css).not.toMatch(/[<>\\]/)
    // 每个大括号都成对，且只出现在这几条规则上
    expect(css.match(/\{/g)).toHaveLength(4)
    expect(css.match(/\}/g)).toHaveLength(4)
  })
})
