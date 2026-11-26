import { flushPromises, mount } from '@vue/test-utils'
import ReviewModeratorEditor from '../../../app/components/admin/review/ReviewModeratorEditor.vue'
import type { ContentArticleDetail } from '../../../app/features/content/model/content-article'
import type { ContentReviewDetail } from '../../../app/features/content/model/content-review'
import type { ContentTaxonomyCatalog } from '../../../app/features/content/api/content-taxonomy'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    ContentRichTextEditor: {
      props: { modelValue: String, testId: String, hiddenContent: Boolean },
      emits: ['update:modelValue'],
      template: '<div :data-testid="testId" :data-hidden-enabled="String(hiddenContent)">{{ modelValue }}</div>'
    },
    ReviewMediaEditor: { template: '<div data-testid="review-media-editor-stub" />' }
  }
}

function baseDetail(current: ContentArticleDetail): ContentReviewDetail {
  return {
    id: '21',
    type: current.type,
    status: 'IN_REVIEW',
    version: 4,
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-27T00:00:00Z',
    publishedAt: null,
    rejectionReason: null,
    author: { id: '9', username: 'author', nickname: '作者', submissionCount: 2, rejectedCount: 0 },
    pending: 'SUBMISSION',
    revision: null,
    current,
    proposed: null,
    media: [],
    history: [],
    riskFlags: []
  }
}

describe('ReviewModeratorEditor', () => {
  it('edits game specifications, download policies, netdisk link gates, visibility and taxonomy in the save payload', async () => {
    const fetchTaxonomy = vi.fn(async (): Promise<ContentTaxonomyCatalog> => ({
      dimensions: [{
        id: '3',
        articleType: 'GAME',
        key: 'genre',
        nameZh: '题材',
        nameEn: 'Genre',
        description: null,
        selectionMode: 'SINGLE',
        active: true,
        position: 0,
        terms: [
          { id: '17', dimensionId: '3', key: 'rpg', nameZh: '角色扮演', nameEn: 'RPG', description: null, parentId: null, active: true, position: 0 },
          { id: '18', dimensionId: '3', key: 'act', nameZh: '动作冒险', nameEn: 'Action', description: null, parentId: null, active: true, position: 1 }
        ]
      }]
    }))

    const gameArticle: ContentArticleDetail = {
      id: '21', authorId: '9', type: 'GAME', status: 'IN_REVIEW', visibility: 'PUBLIC', slug: null,
      title: '小马独立游戏', summary: '简介', bodyHtml: '<p>介绍</p>', rating: 'GENERAL',
      publishedAt: null, updatedAt: '2026-09-27T00:00:00Z', version: 4, tags: ['同人'],
      taxonomy: [{ dimensionKey: 'genre', dimensionNameZh: '题材', dimensionNameEn: 'Genre', termId: '17', termKey: 'rpg', termNameZh: '角色扮演', termNameEn: 'RPG' }],
      downloads: {
        ebookPolicy: 'ALLOW',
        ebookAllowed: true,
        resources: [{ assetId: '301', filename: 'luna-win.zip', kind: 'ARCHIVE', byteSize: 2048, policy: 'ALLOW', allowed: true }]
      },
      cover: null, author: null, stats: { views: 0, likes: 0, comments: 0, favorites: 0 },
      content: {
        kind: 'GAME',
        developer: '旧团队',
        engine: 'RPG Maker',
        releaseDate: '2026-08-01',
        releases: [{
          id: '11',
          versionName: 'v1.0',
          releaseDate: '2026-08-01',
          notes: '',
          position: 0,
          packages: [{
            id: 'p1',
            label: 'Windows 本体',
            fileName: 'luna-win.zip',
            platform: 'WINDOWS',
            architecture: 'X64',
            position: 0,
            source: { id: '301', url: '/media/301', mimeType: 'application/zip', byteSize: 2048, durationMs: null, width: null, height: null }
          }],
          links: [{
            id: '501',
            label: '百度网盘',
            platform: 'WINDOWS',
            host: 'pan.baidu.com',
            position: 0,
            url: 'https://pan.baidu.com/s/1abc',
            downloadPolicy: 'ALLOW',
            extractionCode: '1234'
          }]
        }]
      }
    }

    const wrapper = mount(ReviewModeratorEditor, {
      props: { detail: baseDetail(gameArticle), fetchTaxonomy },
      global
    })
    await flushPromises()

    expect(wrapper.get('[data-testid="admin-review-body"]').attributes('data-hidden-enabled')).toBe('true')

    const devInput = wrapper.get('[data-testid="review-editor-game-developer"]')
    ;(devInput.element as HTMLInputElement).value = ' 溯光工作室 '
    await devInput.trigger('input')

    const engineInput = wrapper.get('[data-testid="review-editor-game-engine"]')
    ;(engineInput.element as HTMLInputElement).value = ' Godot 4.3 '
    await engineInput.trigger('input')

    const dateInput = wrapper.get('[data-testid="review-editor-game-release-date"]')
    ;(dateInput.element as HTMLInputElement).value = '2026-09-15'
    await dateInput.trigger('input')

    const ratingSelect = wrapper.get('[data-testid="review-editor-rating"]')
    ;(ratingSelect.element as HTMLSelectElement).value = 'MATURE'
    await ratingSelect.trigger('change')

    const visibilitySelect = wrapper.get('[data-testid="review-editor-visibility"]')
    ;(visibilitySelect.element as HTMLSelectElement).value = 'MEMBERS_ONLY'
    await visibilitySelect.trigger('change')

    // SINGLE 维度切换子分类：17 -> 18
    await wrapper.get('[data-testid="review-editor-term-18"]').trigger('click')

    // 修改安装包下载条件与网盘链接下载条件
    const pkgPolicySelect = wrapper.get('[data-testid="review-download-asset-301"]')
    ;(pkgPolicySelect.element as HTMLSelectElement).value = 'SIGNIN'
    await pkgPolicySelect.trigger('change')

    const linkPolicySelect = wrapper.get('[data-testid="review-download-link-501"]')
    ;(linkPolicySelect.element as HTMLSelectElement).value = 'REPLY'
    await linkPolicySelect.trigger('change')

    const noteInput = wrapper.get('[data-testid="review-editor-note"]')
    ;(noteInput.element as HTMLInputElement).value = '补充开发团队、调整下载门槛与分类'
    await noteInput.trigger('input')

    await wrapper.get('[data-testid="review-editor-save"]').trigger('click')
    expect(wrapper.emitted('save')?.[0]?.[0]).toEqual(expect.objectContaining({
      title: '小马独立游戏',
      rating: 'MATURE',
      visibility: 'MEMBERS_ONLY',
      taxonomyTermIds: ['18'],
      gameMetadata: {
        developer: '溯光工作室',
        engine: 'Godot 4.3',
        releaseDate: '2026-09-15'
      },
      downloads: {
        resources: [{ assetId: '301', policy: 'SIGNIN' }],
        ebookPolicy: 'ALLOW'
      },
      gameLinkPolicies: [{ linkId: '501', downloadPolicy: 'REPLY' }],
      note: '补充开发团队、调整下载门槛与分类',
      version: 4
    }))
  })

  it('loads literature chapters on demand, enables hidden-content, and saves modified chapters plus ebook download policy', async () => {
    const fetchChapter = vi.fn(async (_articleId: string, chapterId: string) => ({
      id: chapterId,
      title: chapterId === '101' ? '第一章 晨光' : '第二章 远行',
      bodyHtml: `<p>原正文-${chapterId}</p>`,
      wordCount: 10
    }))

    const novelArticle: ContentArticleDetail = {
      id: '21', authorId: '9', type: 'LITERATURE', status: 'IN_REVIEW', visibility: 'PUBLIC', slug: null,
      title: '长篇连载', summary: '小说简介', bodyHtml: '<p>导读</p>', rating: 'GENERAL',
      publishedAt: null, updatedAt: '2026-09-27T00:00:00Z', version: 4, tags: [], taxonomy: [],
      downloads: { ebookPolicy: 'ALLOW', ebookAllowed: true, resources: [] },
      cover: null, author: null, stats: { views: 0, likes: 0, comments: 0, favorites: 0 },
      content: {
        kind: 'LITERATURE',
        wordCount: 20,
        readingMinutes: 1,
        chapters: [
          { id: '101', title: '第一章 晨光', position: 0, wordCount: 10, publishedAt: null },
          { id: '102', title: '第二章 远行', position: 1, wordCount: 10, publishedAt: null }
        ]
      }
    }

    const wrapper = mount(ReviewModeratorEditor, {
      props: { detail: baseDetail(novelArticle), fetchChapter, fetchTaxonomy: async () => ({ dimensions: [] }) },
      global
    })
    await flushPromises()
    expect(fetchChapter).toHaveBeenCalledWith('21', '101', expect.anything())
    expect(wrapper.get('[data-testid="admin-review-chapter-body"]').attributes('data-hidden-enabled')).toBe('true')

    const chapterTitle = wrapper.get('[data-testid="review-editor-chapter-title"]')
    ;(chapterTitle.element as HTMLInputElement).value = '第一章 晨光（修订）'
    await chapterTitle.trigger('input')

    expect(wrapper.get('[data-testid="review-editor-dirty-chapters"]').text()).toContain('1')

    const ebookSelect = wrapper.get('[data-testid="review-download-ebook-policy"]')
    ;(ebookSelect.element as HTMLSelectElement).value = 'DISABLED'
    await ebookSelect.trigger('change')

    const noteInput = wrapper.get('[data-testid="review-editor-note"]')
    ;(noteInput.element as HTMLInputElement).value = '修正第一章标题错字并关闭电子书下载'
    await noteInput.trigger('input')

    await wrapper.get('[data-testid="review-editor-save"]').trigger('click')
    expect(wrapper.emitted('save')?.[0]?.[0]).toEqual(expect.objectContaining({
      chapters: [
        {
          chapterId: '101',
          title: '第一章 晨光（修订）',
          bodyHtml: '<p>原正文-101</p>'
        }
      ],
      downloads: {
        resources: [],
        ebookPolicy: 'DISABLED'
      }
    }))
  })
})
