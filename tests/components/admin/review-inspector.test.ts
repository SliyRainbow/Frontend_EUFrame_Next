/**
 * 审核台右栏：作品信息（标题、简介、分类与标签）跟着左栏正在看的版本走；视频、音乐的左栏是播放器，
 * 封面放在这里看，其它类型的封面在左栏；多集视频用前台同一个选集组件切换分集；作者用读者看到的头像。
 */
import { mount } from '@vue/test-utils'
import ReviewInspector from '../../../app/components/admin/review/ReviewInspector.vue'
import type { ArticleTypedContent, ContentArticleDetail, MediaSource, VideoEpisode } from '../../../app/features/content/model/article'
import type { ContentReviewDetail } from '../../../app/features/content/model/review'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="typeof to === \'string\' ? to : \'\'"><slot /></a>' }
  }
}

function media(id: string, url: string): MediaSource {
  return { id, url, mimeType: 'image/jpeg', byteSize: 1, durationMs: 60_000, width: null, height: null }
}

function episode(index: number): VideoEpisode {
  return { id: `e${index}`, title: `第 ${index} 集`, position: index, poster: null, source: media(`v${index}`, `/video/${index}.mp4`), subtitles: [] }
}

function article(content: ArticleTypedContent, overrides: Partial<ContentArticleDetail> = {}): ContentArticleDetail {
  return {
    id: '5', authorId: '9', type: content.kind, status: 'IN_REVIEW', visibility: 'PUBLIC', title: '送审作品', summary: '',
    bodyHtml: '', rating: 'GENERAL', publishedAt: null, updatedAt: '2026-09-27T00:00:00Z', version: 1, tags: ['小马'],
    taxonomy: [{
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

function mountInspector(shown: ContentArticleDetail) {
  return mount(ReviewInspector, { props: { detail: detail(shown), article: shown, note: '' }, global })
}

describe('ReviewInspector', () => {
  it('shows the shared history icon only for an empty review timeline', async () => {
    const shown = article({ kind: 'VIDEO', episodes: [episode(1)] })
    const wrapper = mountInspector(shown)
    const tab = wrapper.get('[data-testid="review-inspector-tab-history"]')
    await tab.trigger('click')
    expect(tab.text()).toBe('记录')
    const empty = wrapper.get('[data-testid="review-history-empty"]')
    expect(empty.text()).toBe('暂无审核记录')
    expect(empty.find('[data-icon="i-lucide-history"]').exists()).toBe(true)

    await wrapper.setProps({ detail: {
      ...detail(shown),
      history: [{
        id: '91', reviewerId: '3', reviewerName: '林夏', action: 'REVISE', revision: false,
        fromStatus: 'IN_REVIEW', toStatus: 'IN_REVIEW', createdAt: '2026-09-27T00:00:00Z',
        reasonCode: null, reason: null, internalNote: '调整了标题'
      }]
    } })
    expect(wrapper.find('[data-testid="review-history-empty"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="review-event-91"]').text()).toContain('调整了标题')
    expect(tab.text()).toContain('1')
  })

  it('shows what readers get to see about the work, with the cover integrated at the top of the inspector card', () => {
    const wrapper = mountInspector(article({ kind: 'VIDEO', episodes: [episode(1)] }))
    const info = wrapper.get('[data-testid="review-work-info"]')

    expect(wrapper.get('[data-testid="review-cover-thumb"] img').attributes('src')).toBe('/cover.jpg')
    expect(wrapper.find('[data-testid="review-cover-thumb"] a').exists()).toBe(false)
    expect(info.get('[data-testid="review-article-title"]').text()).toBe('送审作品')
    expect(info.text()).toContain('未填写作品简介')
    const basics = info.get('[data-testid="review-basics"]')
    expect(basics.get('[data-testid="review-inspector-taxonomy"]').text()).toContain('动画')
    expect(basics.get('[data-testid="review-inspector-tags"]').text()).toContain('#小马')
    expect(basics.text()).toContain('公开')
    expect(basics.text()).toContain('全年龄')
  })

  it('avoids duplicate summary hints without hiding the summary of another version', async () => {
    const shown = article({ kind: 'VIDEO', episodes: [episode(1)] }, { summary: '  ' })
    const wrapper = mountInspector(shown)
    await wrapper.setProps({ detail: { ...detail(shown), riskFlags: ['EMPTY_SUMMARY', 'MEDIA_NOT_READY'] } })

    expect(wrapper.get('[data-testid="review-check-EMPTY_SUMMARY"]').text()).toContain('缺少简介')
    expect(wrapper.get('[data-testid="review-check-MEDIA_NOT_READY"]').text()).toContain('有文件不可用')
    expect(wrapper.get('[data-testid="review-work-info"]').text()).not.toContain('未填写作品简介')
    await wrapper.setProps({ article: { ...shown, summary: '原稿简介' } })
    expect(wrapper.get('[data-testid="review-work-info"]').text()).toContain('原稿简介')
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

    expect(gameWrapper.get('[data-testid="review-cover-thumb"] img').attributes('src')).toBe('/cover.jpg')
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
    expect(novelWrapper.get('[data-testid="review-cover-thumb"]').classes()).toContain('inspector-cover-hero')
    expect(novelWrapper.get('[data-testid="review-type-specs"]').text()).toContain('1 章')
    expect(novelWrapper.get('[data-testid="review-type-specs"]').text()).toContain('8')

    expect(mountInspector(article({ kind: 'GALLERY', layoutStyle: 'MASONRY', images: [] })).find('[data-testid="review-cover-thumb"]').exists()).toBe(true)
  })

  it('keeps the overview pane focused on pure metadata and reports episode count without embedding the playback selector', () => {
    const wrapper = mountInspector(article({ kind: 'VIDEO', episodes: [episode(1), episode(2)] }))

    expect(wrapper.find('[data-testid="review-episodes"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="review-type-specs"]').text()).toContain('2')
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

  it('renders type-specific missing media notice and shared icon empty state on media tab', () => {
    const shown = article({ kind: 'VIDEO', episodes: [] })
    const wrapper = mount(ReviewInspector, {
      props: {
        detail: {
          ...detail(shown),
          media: [],
          riskFlags: ['MISSING_REQUIRED_MEDIA']
        },
        article: shown,
        note: ''
      },
      global
    })

    const alertText = wrapper.get('[data-testid="review-check-MISSING_REQUIRED_MEDIA"]').text()
    expect(alertText).toContain('当前视频作品未上传分集片源')
    expect(alertText).not.toContain('音乐无曲目')

    const mediaEmpty = wrapper.get('[data-testid="review-media-empty"]')
    expect(mediaEmpty.find('[data-icon="i-lucide-folder-open"]').exists()).toBe(true)
    expect(mediaEmpty.text()).toBe('暂无引用素材')
  })
})
