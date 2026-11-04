import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const gamePage = readFileSync(resolve(process.cwd(), 'app/pages/games/[id].vue'), 'utf8')

describe('game detail recommendation layout', () => {
  it('uses one reusable recommendation block in the sidebar, wired like the other detail pages', () => {
    expect(gamePage.match(/<ContentRecommendationList\b/g)).toHaveLength(1)
    // 刻意不带 !error：加载失败时推荐位与其它组件一样停在骨架屏，不整块消失。
    expect(gamePage).toContain('v-if="detail.recommendations.length || showSkeleton || recommendationsPending"')
    expect(gamePage).toContain(':items="detail.recommendations"')
    expect(gamePage).toContain(':loading="showSkeleton || recommendationsPending"')
  })

  it('keeps downloads in the action bar dialog, cloud-drive links included, instead of a second list in the page', () => {
    // 操作栏的下载按钮在移动端是悬浮栏，正文列不再另列一份下载
    expect(gamePage).not.toContain('GameDownloadSection')
    expect(gamePage).toContain(`p.key === 'download' ? contentDownload.open(detail.downloadGroups ?? [])`)
    expect(gamePage).toContain(':revealed="gameLinks.revealed.value"')
    expect(gamePage).toContain('@reveal-link="gameLinks.reveal"')
    expect(gamePage).toContain('@copy-code="gameLinks.copyCode"')
  })

  it('wraps the introduction in the same white block as the video and music pages', () => {
    const surface = gamePage.match(/<article data-testid="game-description-surface" class="([^"]+)"/)?.[1] ?? ''
    expect(surface.split(' ')).toEqual(expect.arrayContaining(['border', 'border-slate-100', 'bg-white', 'p-5', 'dark:bg-slate-900']))
  })

  it('opens with the shared detail header and keeps the tags at the end of the introduction, like the other detail pages', () => {
    expect(gamePage).toContain('<ContentDetailHeader')
    expect(gamePage).not.toContain('GameDetailHero')
    const article = gamePage.slice(gamePage.indexOf('<article data-testid="game-description-surface"'), gamePage.indexOf('</article>'))
    expect(article).toContain('<ContentTagList')
    expect(gamePage.match(/<ContentTagList\b/g)).toHaveLength(1)
  })

  it('takes recommendationsPending out of useGameDetail so the block can render its skeleton', () => {
    expect(gamePage).toMatch(/\{[^}]*\brecommendationsPending\b[^}]*\}\s*=\s*useGameDetail\(/)
  })
})
