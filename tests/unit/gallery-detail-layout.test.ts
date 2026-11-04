import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const galleryPage = readFileSync(resolve(process.cwd(), 'app/pages/gallery/[id].vue'), 'utf8')

describe('gallery detail recommendation layout', () => {
  it('uses one reusable video-detail recommendation block in the sidebar', () => {
    expect(galleryPage.match(/<ContentRecommendationList\b/g)).toHaveLength(1)
    // 刻意不带 !error：加载失败时推荐位与其它组件一样停在骨架屏，不整块消失。
    expect(galleryPage).toContain('v-if="detail.recommendations.length || showSkeleton || recommendationsPending"')
    expect(galleryPage).toContain(':items="detail.recommendations"')
    expect(galleryPage).not.toContain('layout="horizontal"')
  })

  it('does not render the retired gallery information or bespoke recommendation grid', () => {
    for (const retired of [
      'gallery.detail.infoTitle',
      'gallery.detail.layout',
      'gallery.detail.layouts.',
      'gallery-related-section',
      '画廊精选',
      'More Like This',
      'resolveArticleDetailRoute',
      'safeImageUrl'
    ]) {
      expect(galleryPage).not.toContain(retired)
    }
  })
})
