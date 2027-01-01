/**
 * 审核台：待审的是什么决定底部的结论条与可用的处置；修订稿送审时先给改动清单、可以切换对照两个版本，
 * 这期间不能做审核员修订（修订稿一通过就会整份替换线上内容）；动作只发出意图，由页面处理。
 */
import { flushPromises, mount } from '@vue/test-utils'
import ReviewWorkbench from '../../../app/components/admin/review/ReviewWorkbench.vue'
import type { ContentArticleDetail } from '../../../app/features/content/model/article'
import type { ContentReviewDetail } from '../../../app/features/content/model/review'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    NuxtLink: { template: '<a><slot /></a>' },
    ReviewModeratorEditor: { template: '<div data-testid="moderator-editor-stub" />' },
    // 播放器另有测试；这里不等它异步加载，挂真的会在测试结束后才去加载播放器
    VideoPlayerPanel: { props: ['player'], template: '<div data-testid="video-player-stub" :data-source="player.sourceUrl" />' }
  }
}

function video(title: string, episodeTitle = '第一集'): ContentArticleDetail {
  return {
    id: '5', authorId: '9', type: 'VIDEO', status: 'PUBLISHED', visibility: 'PUBLIC', title, summary: '简介',
    bodyHtml: '<p>介绍</p>', rating: 'GENERAL', publishedAt: null, updatedAt: '2026-09-27T00:00:00Z', version: 3, tags: [],
    taxonomy: [], cover: null, author: null, stats: { views: 0, likes: 0, comments: 0, favorites: 0 },
    content: { kind: 'VIDEO', episodes: [{ id: '11', title: episodeTitle, position: 0,
      source: { id: '101', url: '/media/101', mimeType: 'video/mp4', byteSize: 1, durationMs: 1000, width: null, height: null },
      poster: null, subtitles: [] }] }
  }
}

function detail(overrides: Partial<ContentReviewDetail> = {}): ContentReviewDetail {
  return {
    id: '5', type: 'VIDEO', status: 'IN_REVIEW', version: 3, createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-27T00:00:00Z',
    publishedAt: null, rejectionReason: null,
    author: { id: '9', username: 'author', nickname: '作者', submissionCount: 2, rejectedCount: 0 },
    pending: 'SUBMISSION', revision: null, current: video('送审的作品'), proposed: null, media: [], history: [], riskFlags: [],
    ...overrides
  }
}

describe('ReviewWorkbench', () => {
  beforeEach(() => {
    // 这些用例直接操作常驻检查卡，窄屏抽屉的开关与滚动由浏览器用例覆盖。
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  })

  it('decides a submission: approve and reject carry the internal note', async () => {
    const wrapper = mount(ReviewWorkbench, { props: { detail: detail() }, global })

    expect(wrapper.get('[data-testid="review-decision"]').text()).toContain('通过后作品立即公开')
    const note = wrapper.get('[data-testid="review-internal-note"]')
    ;(note.element as HTMLInputElement).value = '  画面没问题  '
    await note.trigger('input')

    await wrapper.get('[data-testid="review-approve"]').trigger('click')
    await wrapper.get('[data-testid="review-reject"]').trigger('click')
    expect(wrapper.emitted('approve')).toEqual([['画面没问题']])
    expect(wrapper.emitted('moderate')).toEqual([['reject', '画面没问题']])
    // 送审中的作品还没有公开，不能下架
    expect(wrapper.find('[data-testid="review-take-down"]').exists()).toBe(false)
  })

  it('compares a submitted revision with the live version and allows in-place moderator editing of the pending revision', async () => {
    const wrapper = mount(ReviewWorkbench, {
      props: {
        detail: detail({
          status: 'PUBLISHED', pending: 'REVISION', current: video('线上标题'), proposed: video('改后的标题', '重剪的第一集'),
          revision: { status: 'IN_REVIEW', submittedAt: '2026-09-27T00:00:00Z', updatedAt: '2026-09-27T00:00:00Z', rejectionReason: null }
        })
      },
      global
    })

    expect(wrapper.get('[data-testid="review-change-title"]').text()).toContain('「线上标题」→「改后的标题」')
    expect(wrapper.get('[data-testid="review-article-title"]').text()).toBe('改后的标题')
    expect(wrapper.get('[data-testid="review-decision"]').text()).toContain('驳回则线上版本保持不变')
    expect(wrapper.find('[data-testid="review-start-editing"]').exists()).toBe(true)

    await wrapper.get('[data-testid="review-version-current"]').trigger('click')
    expect(wrapper.get('[data-testid="review-article-title"]').text()).toBe('线上标题')
  })

  it('lets a published work without pending content be revised, taken down or deleted, but not decided', async () => {
    const wrapper = mount(ReviewWorkbench, { props: { detail: detail({ status: 'PUBLISHED', pending: null }) }, global })

    expect(wrapper.find('[data-testid="review-decision"]').exists()).toBe(false)
    await wrapper.get('[data-testid="review-take-down"]').trigger('click')
    await wrapper.get('[data-testid="review-delete"]').trigger('click')
    expect(wrapper.emitted('moderate')).toEqual([['takeDown', undefined], ['delete', undefined]])

    await wrapper.get('[data-testid="review-start-editing"]').trigger('click')
    expect(wrapper.find('[data-testid="moderator-editor-stub"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="review-internal-note"]').exists()).toBe(false)
  })

  it('plays the episode picked in the right column and starts over when another version is shown', async () => {
    const twoEpisodes = (title: string): ContentArticleDetail => {
      const base = video(title)
      if (base.content.kind !== 'VIDEO') throw new Error('fixture')
      const [first] = base.content.episodes
      return { ...base, content: { kind: 'VIDEO', episodes: [first!, { ...first!, id: '12', title: '第二集', position: 1, source: { ...first!.source, id: '102', url: '/media/102' } }] } }
    }
    const wrapper = mount(ReviewWorkbench, {
      props: {
        detail: detail({
          status: 'PUBLISHED', pending: 'REVISION', current: twoEpisodes('线上标题'), proposed: twoEpisodes('改后的标题'),
          revision: { status: 'IN_REVIEW', submittedAt: '2026-09-27T00:00:00Z', updatedAt: '2026-09-27T00:00:00Z', rejectionReason: null }
        })
      },
      global
    })
    await vi.dynamicImportSettled()
    await flushPromises()
    const source = () => wrapper.get('[data-testid="video-player-stub"]').attributes('data-source')
    expect(source()).toBe('/media/101')

    await wrapper.get('[data-testid="review-episodes"]').findAll('[data-testid="video-episode-item"]')[1]!.trigger('click')
    expect(source()).toBe('/media/102')

    await wrapper.get('[data-testid="review-version-current"]').trigger('click')
    expect(wrapper.get('[data-testid="review-article-title"]').text()).toBe('线上标题')
    expect(source()).toBe('/media/101')
  })

  it('lists referenced files without inventing a size for migrated ones', () => {
    const file = { mediaKind: 'IMAGE', mimeType: 'image/jpeg', sha256: '', status: 'READY', durationMs: null, caption: null, editable: false }
    const wrapper = mount(ReviewWorkbench, {
      props: {
        detail: detail({
          media: [
            { ...file, id: '1', role: 'COVER', originalFilename: 'legacy-cover.jpg', byteSize: 0, previewUrl: '/media/1' },
            { ...file, id: '2', role: 'ATTACHMENT', originalFilename: 'new-upload.zip', byteSize: 2048, previewUrl: '/media/2' }
          ]
        })
      },
      global
    })

    const rows = wrapper.findAll('.compact-media-list li').map(row => row.text())
    // 老站迁来的文件库里记的大小是 0，其实是没记
    expect(rows[0]).not.toContain('0 B')
    expect(rows[1]).toContain('2.0 KB')
  })

  it('shows why a resubmitted work was rejected last time', () => {
    const wrapper = mount(ReviewWorkbench, { props: { detail: detail({ rejectionReason: '缺少字幕' }) }, global })
    expect(wrapper.text()).toContain('上次驳回原因：缺少字幕')
  })
})
