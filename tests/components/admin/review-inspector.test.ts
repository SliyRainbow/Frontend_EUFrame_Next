/**
 * 审核台右栏：作品信息（标题、简介、分类与标签）跟着左栏正在看的版本走；视频、音乐的左栏是播放器，
 * 封面放在这里看，其它类型的封面在左栏；多集视频用前台同一个选集组件切换分集；作者用读者看到的头像。
 */
import { mount } from '@vue/test-utils'
import ReviewInspector from '../../../app/components/admin/review/ReviewInspector.vue'
import type { ArticleTypedContent, ContentArticleDetail, MediaSource, VideoEpisode } from '../../../app/features/content/model/content-article'
import type { ContentReviewDetail } from '../../../app/features/content/model/content-review'

const global = { stubs: { UIcon: { props: ['name'], template: '<span :data-icon="name" />' } } }

function media(id: string, url: string): MediaSource {
  return { id, url, mimeType: 'image/jpeg', byteSize: 1, durationMs: 60_000, width: null, height: null }
}

function episode(index: number): VideoEpisode {
  return { id: `e${index}`, title: `第 ${index} 集`, position: index, poster: null, source: media(`v${index}`, `/video/${index}.mp4`), subtitles: [] }
}

function article(content: ArticleTypedContent, overrides: Partial<ContentArticleDetail> = {}): ContentArticleDetail {
  return {
    id: '5', authorId: '9', type: content.kind, status: 'IN_REVIEW', visibility: 'PUBLIC', slug: null, title: '送审作品', summary: '',
    bodyHtml: '', rating: 'GENERAL', publishedAt: null, updatedAt: '2026-09-27T00:00:00Z', version: 1, tags: ['小马'],
    taxonomy: [{
      dimensionKey: 'category', dimensionNameZh: '分类', dimensionNameEn: 'Category',
      termId: '3', termKey: 'animation', termNameZh: '动画', termNameEn: 'Animation'
    }],
    cover: media('cover', '/cover.jpg'), author: null, stats: { views: 0, likes: 0, comments: 0, favorites: 0 },
    content, ...overrides
  }
}

function detail(current: ContentArticleDetail): ContentReviewDetail {
  return {
    id: '5', type: current.type, status: 'IN_REVIEW', version: 1, createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-27T00:00:00Z',
    publishedAt: null, rejectionReason: null,
    author: { id: '9', username: 'author', nickname: '作者', submissionCount: 2, rejectedCount: 0 },
    pending: 'SUBMISSION', revision: null, current, proposed: null, media: [], history: [], riskFlags: []
  }
}

function mountInspector(shown: ContentArticleDetail, episodeIndex = 0) {
  return mount(ReviewInspector, { props: { detail: detail(shown), article: shown, note: '', episode: episodeIndex }, global })
}

describe('ReviewInspector', () => {
  it('shows what readers get to see about the work, with the cover when the left column is a player', () => {
    const info = mountInspector(article({ kind: 'VIDEO', episodes: [episode(1)] })).get('[data-testid="review-work-info"]')

    expect(info.get('[data-testid="review-cover-thumb"] a').attributes('href')).toBe('/cover.jpg')
    expect(info.get('[data-testid="review-article-title"]').text()).toBe('送审作品')
    expect(info.text()).toContain('未填写作品简介')
    expect(info.text()).toContain('动画')
    expect(info.text()).toContain('#小马')
  })

  it('shows the cover thumbnail and type-specific specifications for every content type in the work card', () => {
    const gameWrapper = mountInspector(article({
      kind: 'GAME',
      developer: '溯光工作室',
      engine: 'Godot 4.3',
      releaseDate: '2026-09-15',
      releases: [{
        id: 'r1',
        versionName: 'v1.2.0',
        releaseDate: '2026-09-15',
        notes: '正式版',
        position: 0,
        packages: [{
          id: 'p1', label: '本体', fileName: 'game.zip', platform: 'WINDOWS', architecture: 'X64', position: 0,
          source: media('pkg1', '/pkg/1.zip')
        }],
        links: []
      }]
    }))

    expect(gameWrapper.get('[data-testid="review-cover-thumb"] a').attributes('href')).toBe('/cover.jpg')
    const gameSpecs = gameWrapper.get('[data-testid="review-type-specs"]').text()
    expect(gameSpecs).toContain('Windows')
    expect(gameSpecs).toContain('溯光工作室')
    expect(gameSpecs).toContain('Godot 4.3')
    expect(gameSpecs).toContain('2026-09-15')
    expect(gameSpecs).toContain('v1.2.0')
    expect(gameWrapper.text()).toContain('发布账号')

    const novelWrapper = mountInspector(article({
      kind: 'LITERATURE',
      wordCount: 3600,
      readingMinutes: 8,
      chapters: [{ id: '101', title: '第一章', position: 0, wordCount: 3600, publishedAt: null }]
    }))
    expect(novelWrapper.get('[data-testid="review-cover-thumb"]').classes()).toContain('work-cover--book')
    expect(novelWrapper.get('[data-testid="review-type-specs"]').text()).toContain('1 章')
    expect(novelWrapper.get('[data-testid="review-type-specs"]').text()).toContain('8')

    expect(mountInspector(article({ kind: 'GALLERY', layoutStyle: 'MASONRY', images: [] })).find('[data-testid="review-cover-thumb"]').exists()).toBe(true)
  })

  it('switches episodes with the site episode list and hides it for a single episode', async () => {
    const wrapper = mountInspector(article({ kind: 'VIDEO', episodes: [episode(1), episode(2)] }))

    const items = wrapper.get('[data-testid="review-episodes"]').findAll('[data-testid="video-episode-item"]')
    expect(items.map(item => item.text())).toEqual([expect.stringContaining('第 1 集'), expect.stringContaining('第 2 集')])
    await items[1]!.trigger('click')
    expect(wrapper.emitted('update:episode')).toEqual([[1]])

    expect(mountInspector(article({ kind: 'VIDEO', episodes: [episode(1)] })).find('[data-testid="review-episodes"]').exists()).toBe(false)
  })

  it('shows the avatar readers see next to the author and falls back to the initial', async () => {
    const game: ArticleTypedContent = { kind: 'GAME', developer: '', engine: '', releaseDate: null, releases: [] }
    const wrapper = mountInspector(article(game, { author: { id: '9', displayName: '作者', avatarUrl: '/avatars/9.png' } }))

    const avatar = wrapper.get('[data-testid="review-author-avatar"]')
    expect(avatar.attributes('src')).toBe('/avatars/9.png')
    // 头像文件取不到：换回名字首字，不留一个破图
    await avatar.trigger('error')
    expect(wrapper.find('[data-testid="review-author-avatar"]').exists()).toBe(false)
    expect(wrapper.get('.author-avatar').text()).toBe('作')

    // 作者没有设头像
    const plain = mountInspector(article(game))
    expect(plain.find('[data-testid="review-author-avatar"]').exists()).toBe(false)
    expect(plain.get('.author-avatar').text()).toBe('作')
  })

  it('filters referenced files by role and collapses lists exceeding six items', async () => {
    const shown = article({ kind: 'GALLERY', layoutStyle: 'MASONRY', images: [] })
    const wrapper = mount(ReviewInspector, {
      props: {
        detail: {
          ...detail(shown),
          media: Array.from({ length: 8 }, (_, index) => ({
            id: String(index + 1),
            role: index === 0 ? 'COVER' : 'GALLERY_IMAGE',
            originalFilename: `img-${index + 1}.png`,
            mediaKind: 'IMAGE',
            mimeType: 'image/png',
            byteSize: 1024,
            sha256: null,
            status: 'READY',
            durationMs: null,
            previewUrl: `/media/${index + 1}`,
            caption: null,
            editable: true
          }))
        },
        article: shown,
        note: '',
        episode: 0
      },
      global
    })

    expect(wrapper.findAll('.compact-media-list li')).toHaveLength(6)
    await wrapper.get('.media-collapse-toggle').trigger('click')
    expect(wrapper.findAll('.compact-media-list li')).toHaveLength(8)
  })
})
