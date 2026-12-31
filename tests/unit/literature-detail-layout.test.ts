import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const literaturePage = readFileSync(resolve(process.cwd(), 'app/pages/literature/[id]/index.vue'), 'utf8')

describe('literature detail recommendation layout', () => {
  it('uses one reusable recommendation block in the sidebar, wired like the other detail pages', () => {
    expect(literaturePage.match(/<ContentRecommendationList\b/g)).toHaveLength(1)
    // 刻意不带 !error：加载失败时推荐位与其它组件一样停在骨架屏，不整块消失。
    expect(literaturePage).toContain('v-if="detail.recommendations.length || showSkeleton || recommendationsPending"')
    expect(literaturePage).toContain(':items="detail.recommendations"')
    expect(literaturePage).toContain(':loading="showSkeleton || recommendationsPending"')
  })

  it('opens with the same header as the other detail pages and says words and reading time only there', () => {
    expect(literaturePage).toContain('<ContentDetailHeader')
    expect(literaturePage).not.toContain('LiteratureReadingHero')
    // 右栏不再另放一块「阅读信息」重复字数与阅读时长
    expect(literaturePage).not.toContain('literature.detail.readingInfo')
    expect(literaturePage).toContain('<LiteratureReadingGuide')
  })

  it('puts the text in the same white block as the video and music descriptions, tags at its end', () => {
    const surface = literaturePage.match(/<section\b[^>]*data-testid="literature-intro" class="([^"]+)"/)?.[1] ?? ''
    expect(surface.split(' ')).toEqual(expect.arrayContaining(['bg-white', 'dark:bg-slate-900']))
    expect(surface.split(' ')).not.toContain('border')
    expect(surface).not.toContain('md-sys-color-surface')
    const start = literaturePage.indexOf('data-testid="literature-intro"')
    const description = literaturePage.slice(start, literaturePage.indexOf('</section>', start))
    expect(description).toContain('<ContentTagList')
  })

  it('takes recommendationsPending out of useContentDetailPage backed by useLiteratureDetail so the block can render its skeleton', () => {
    expect(literaturePage).toMatch(/\{[^}]*\brecommendationsPending\b[^}]*\}\s*=\s*useContentDetailPage\(/)
    expect(literaturePage).toMatch(/useDetail:[^\n]*useLiteratureDetail\(/)
  })
})
