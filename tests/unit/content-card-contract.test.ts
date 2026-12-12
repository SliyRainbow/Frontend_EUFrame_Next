/**
 * 内容卡片的外观契约，两条：
 *
 * 一、悬停时卡片不上浮、不加深阴影。
 *
 * 卡片家族以 VideoCard 为基准（规范写在它的文件头）：悬停只让标题变蓝、封面图微放大。
 * 游戏卡和文学卡曾经各自加过"悬停上浮 4px + 阴影加深 + 边框变色"，图集卡加过阴影加深，
 * 同一个列表里有的卡会跳、有的不会，看着很乱——这是一次明确的设计决定，不是个人口味，
 * 所以写成测试守住，免得下一次"让卡片更精致"又把它们加回来。
 *
 * 拦截范围：
 * - Tailwind 类：hover:/group-hover: 上的 translate-y（上浮）与 shadow（阴影）。
 * - transition-all：它会给所有属性（含布局属性）加过渡，上浮和阴影多半是借它溜进来的，
 *   卡片只需要 transition（颜色 / 透明度 / transform）。
 * - scoped CSS 里 :hover 规则中的 box-shadow。
 *
 * 不拦：图集卡浮层在悬停时的 translateY 渐显——那是卡片内部的信息浮现，不是卡片在动。
 *
 * 二、卡片底色走上下文令牌 --ef-content-card-surface，不写死色彩角色。
 *
 * 卡片没有边框，边界全靠它和背景之间的色差。个人主页的作品面板本身就是
 * surface-container-low，而卡片也写死了同一个颜色，两者色差为零，卡片边界消失。
 * 所以卡片只引用令牌，抬高的面板负责把令牌改写成更高一档的角色。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'

const CARDS_DIR = 'app/components/content/cards'

const FORBIDDEN_CLASSES: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /(?:group-)?hover:-?translate-y-[\w.[\]-]+/gu, reason: '悬停上浮' },
  { pattern: /(?:group-)?hover:shadow(?:-[\w.[\](),/-]+)?/gu, reason: '悬停阴影' },
  { pattern: /\btransition-all\b/gu, reason: 'transition-all' }
]

function vueFiles(root: string): string[] {
  return readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const path = join(root, entry.name)
    return entry.isDirectory() ? vueFiles(path) : extname(entry.name) === '.vue' ? [path] : []
  })
}

/** 注释里会描述"不要上浮"之类的话，先剥掉，免得说明文字自己被抓 */
function withoutComments(source: string): string {
  return source
    .replace(/<!--[\s\S]*?-->/gu, '')
    .replace(/\/\*[\s\S]*?\*\//gu, '')
    .replace(/^[^\S\n]*\/\/.*$/gmu, '')
}

describe('内容卡片悬停交互契约', () => {
  const projectRoot = resolve(process.cwd())
  const files = vueFiles(resolve(projectRoot, CARDS_DIR))

  it('扫描到了卡片文件（目录挪走时这条先红，免得契约静默失效）', () => {
    expect(files.length).toBeGreaterThan(5)
  })

  it('没有任何卡片在悬停时上浮、加深阴影或用 transition-all', () => {
    const violations: string[] = []

    for (const file of files) {
      const source = withoutComments(readFileSync(file, 'utf8'))
      for (const { pattern, reason } of FORBIDDEN_CLASSES) {
        for (const [match] of source.matchAll(pattern)) {
          violations.push(`${relative(projectRoot, file)}: ${reason} (${match})`)
        }
      }
      for (const [rule] of source.matchAll(/:hover[^{]*\{[^}]*box-shadow[^}]*\}/gu)) {
        violations.push(`${relative(projectRoot, file)}: 悬停阴影 (${rule.replace(/\s+/gu, ' ').slice(0, 60)})`)
      }
    }

    expect(violations).toEqual([])
  })
})

describe('内容卡片底色契约', () => {
  const projectRoot = resolve(process.cwd())
  /** 有自身底色的卡片与它们的骨架（图集卡是整张图片，没有底色可言，不在此列） */
  const SURFACED = [
    'app/components/content/cards/VideoCard.vue',
    'app/components/content/cards/GameCard.vue',
    'app/components/content/cards/LiteratureBookCard.vue',
    'app/components/content/cards/MusicMiniCard.vue',
    'app/components/content/skeletons/VideoCardSkeleton.vue',
    'app/components/content/skeletons/GameCardSkeleton.vue',
    'app/components/content/skeletons/LiteratureBookCardSkeleton.vue',
    'app/components/content/skeletons/MusicMiniCardSkeleton.vue'
  ]
  const TOKEN_CLASS = 'bg-[var(--ef-content-card-surface)]'
  const css = readFileSync(resolve(projectRoot, 'app/assets/css/main.css'), 'utf8')

  it('每张卡片和骨架都取令牌，而不是写死某个色彩角色', () => {
    const violations = SURFACED.flatMap((file) => {
      const source = withoutComments(readFileSync(resolve(projectRoot, file), 'utf8'))
      const problems: string[] = []
      if (!source.includes(TOKEN_CLASS)) problems.push(`${file}: 缺少 ${TOKEN_CLASS}`)
      if (/bg-\[var\(--md-sys-color-surface-container-low\)\]/u.test(source)) {
        problems.push(`${file}: 写死了 surface-container-low`)
      }
      return problems
    })

    expect(violations).toEqual([])
  })

  it('媒介区（封面 / 缩略图）的空位也取令牌', () => {
    // 写死 slate-100 时，卡片一被抬高，空位就比卡片还浅，像在卡片上开了个洞
    const MEDIA_CLASS = 'bg-[var(--ef-content-card-media)]'
    const cards = ['VideoCard', 'GameCard', 'LiteratureBookCard', 'MusicMiniCard', 'GalleryCard']
      .map(name => `app/components/content/cards/${name}.vue`)
    const missing = cards.filter(file => !readFileSync(resolve(projectRoot, file), 'utf8').includes(MEDIA_CLASS))

    expect(missing).toEqual([])
  })

  it('个人主页作品面板把两个令牌都改写成比自身更高的角色，卡片才不会和面板同色', () => {
    const role = (source: string | undefined, token: string) =>
      source?.match(new RegExp(`${token}:\\s*var\\((--md-sys-color-[\\w-]+)\\)`, 'u'))?.[1]
    // 找到给 user-home-content 上底色的那条规则，看它有没有同时改写令牌
    const panelRule = [...css.matchAll(/([^{}]+)\{([^}]*)\}/gu)]
      .find(([, selectors, body]) => selectors!.includes('[data-testid="user-home-content"]') && /background-color:/u.test(body!))
    const panelBody = panelRule?.[2]
    const panelBackground = role(panelBody, 'background-color')
    const nestedSurface = role(panelBody, '--ef-content-card-surface')
    const nestedMedia = role(panelBody, '--ef-content-card-media')

    expect(role(css, '--ef-content-card-surface')).toBe('--md-sys-color-surface-container-low')
    expect(panelBackground).toBe('--md-sys-color-surface-container-low')
    expect(nestedSurface).toBeDefined()
    expect(nestedSurface).not.toBe(panelBackground)
    // 空位要和卡片本身再区分开，否则没封面的卡片上半截会和卡片融成一片
    expect(nestedMedia).toBeDefined()
    expect(nestedMedia).not.toBe(nestedSurface)
  })
})
