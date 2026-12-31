/**
 * 主题设置的边界把关：任何来源（接口、缓存、导入的文件）的设置都逐项收成合法的一份——
 * 不合规的那一项回落到默认，别的照用；能拼进样式或链接的危险写法一律进不来。
 * 导出再导入原样回来；认不出的文件不收。
 */
import {
  cleanText,
  defaultThemeSettings,
  isInternalPath,
  isLayoutKey,
  isThemeImageUrl,
  normalizeThemeSettings,
  shortcutProblem
} from '../../app/features/theme/model/settings'
import { parseThemeFile, themeFileOf } from '../../app/features/theme/model/file'

describe('theme settings', () => {
  it('reads nothing as the site default', () => {
    for (const raw of [undefined, null, 'x', 42, [], {}]) expect(normalizeThemeSettings(raw)).toEqual(defaultThemeSettings())
  })

  it('keeps every valid part and drops only the part that is not', () => {
    const settings = normalizeThemeSettings({
      palette: { primary: '#2E7D32', secondary: 'red', tertiary: '#AbCdEf', contrast: 'HIGH' },
      corners: 'ROUNDED-ISH',
      font: 'SERIF',
      scale: 97,
      background: { style: 'IMAGE', image: { url: 'javascript:alert(1)' }, showThrough: 45, blur: 6 },
      sidebar: { order: ['music', 'Music', 'music', '<b>'], hidden: ['market'], collapsed: 'yes', shortcuts: [
        { label: ' 水区 ', path: '/community?board=water', icon: 'star' },
        { label: '钓鱼', path: '//evil.example.com', icon: 'link' },
        { label: '', path: '/' }
      ] },
      home: { hero: { display: 'COMPACT', image: '/api/uploads/h.png', title: '换\n行' }, feeds: { initial: 'latest' }, columns: 9 }
    })

    expect(settings.palette).toEqual({ primary: '#2e7d32', secondary: null, tertiary: '#abcdef', neutral: null, contrast: 'HIGH' })
    expect(settings.corners).toBe('MEDIUM')
    expect(settings.font).toBe('SERIF')
    expect(settings.scale).toBe(100)
    // 图片地址不合规：背景退回纯色，透出与虚化的数值照用
    expect(settings.background).toEqual({ style: 'PLAIN', pattern: null, gradient: null, image: null, showThrough: 45, blur: 6 })
    expect(settings.sidebar).toEqual({
      order: ['music'], hidden: ['market'], collapsed: false,
      shortcuts: [{ label: '水区', path: '/community?board=water', icon: 'star' }]
    })
    expect(settings.home).toEqual({
      hero: { display: 'COMPACT', image: '/api/uploads/h.png', title: null, subtitle: null },
      feeds: { order: [], hidden: [], initial: 'latest' },
      columns: 4
    })
  })

  it('keeps only the part of the chosen background', () => {
    expect(normalizeThemeSettings({ background: { style: 'PATTERN', pattern: 'STARS', image: { url: '/api/uploads/a.png' } } }).background)
      .toMatchObject({ style: 'PATTERN', pattern: 'STARS', image: null, gradient: null })
    expect(normalizeThemeSettings({ background: { style: 'GRADIENT', gradient: { from: '#FFFFFF', to: '#000000', angle: 90 } } }).background)
      .toMatchObject({ style: 'GRADIENT', gradient: { from: '#ffffff', to: '#000000', angle: 90 } })
    expect(normalizeThemeSettings({ background: { style: 'PATTERN', pattern: 'SPIRALS' } }).background.style).toBe('PLAIN')
  })

  it('takes only image addresses the upload service hands out, with nothing that could break out of url()', () => {
    for (const url of [
      '/api/v1/media/1/content',
      '/api/v1/media/123456789012345678/content',
      '/api/uploads/a.png',
      'https://cdn.example.com/x/a.webp'
    ]) expect(isThemeImageUrl(url), url).toBe(true)
    for (const url of [
      'javascript:alert(1)', 'data:image/png;base64,AAAA', 'http://cdn.example.com/a.png', '//evil.example.com/a.png',
      '/api/v1/media/0/content', '/api/v1/media/1234567890123456789/content', '/api/v1/media/12/content?x=1',
      '/api/uploads/../secret.png', '/elsewhere/a.png', 'https://cdn.example.com', 'https://cdn.example.com/a.png")}body{x:y',
      'https://cdn.example.com/a b.png', 'https://cdn.example.com/a\'.png', 'https://cdn.example.com/a(1).png',
      'https://user:pw@cdn.example.com/a.png', 'HTTPS://cdn.example.com/a.png'
    ]) expect(isThemeImageUrl(url), url).toBe(false)
  })

  it('lets a shortcut lead only to a page of this site', () => {
    for (const path of ['/', '/community?board=water', '/search?q=%E5%B0%8F%E9%A9%AC#top']) expect(isInternalPath(path)).toBe(true)
    for (const path of ['https://evil.example.com', '//evil.example.com', '/\\evil.example.com', 'javascript:alert(1)',
      'community', '/a b', '/"onmouseover="x', '/' + 'a'.repeat(200)]) expect(isInternalPath(path), path).toBe(false)
    expect(shortcutProblem({ label: '水区', path: '/community', icon: null })).toBeNull()
    expect(shortcutProblem({ label: '  ', path: '/community', icon: null })).toBe('label')
    expect(shortcutProblem({ label: '字'.repeat(13), path: '/community', icon: null })).toBe('label')
    expect(shortcutProblem({ label: '水区', path: 'https://evil.example.com', icon: null })).toBe('path')
  })

  it('treats layout entries and text as plain identifiers and single lines', () => {
    expect(isLayoutKey('check-in')).toBe(true)
    for (const key of ['Video', '1video', 'video game', '-x', 'a'.repeat(33)]) expect(isLayoutKey(key)).toBe(false)
    expect(cleanText('  我的小马站 ', 24)).toBe('我的小马站')
    expect(cleanText('<b>粗</b>', 24)).toBe('<b>粗</b>')
    expect(cleanText('换\n行', 24)).toBeNull()
    expect(cleanText('字'.repeat(25), 24)).toBeNull()
  })

  it('exports a file that imports back unchanged and refuses anything else', () => {
    const settings = normalizeThemeSettings({ palette: { primary: '#1565c0' }, font: 'KAI', home: { columns: 6 } })

    expect(parseThemeFile(themeFileOf(settings))).toEqual(settings)
    expect(parseThemeFile('not json')).toBeNull()
    expect(parseThemeFile(JSON.stringify({ settings }))).toBeNull()
    expect(parseThemeFile(JSON.stringify({ format: 'euframe-theme', schemaVersion: 99, settings }))).toBeNull()
    expect(parseThemeFile(JSON.stringify({ format: 'euframe-theme', schemaVersion: 1, settings: { font: 'Comic Sans' } })))
      .toEqual(defaultThemeSettings())
  })
})
