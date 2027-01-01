/**
 * 审核台游戏交付资源收口核验（右栏「素材」页签单一事实源）：
 * - 单一未命名默认版本直接以扁平资源行展示，不渲染「未标注版本」与「0 条」等噪音；
 * - 多版本采用胶囊切换并在修订稿中自动聚焦首个变更版本，支持网盘提取码与安装包 SHA-256 一键复制；
 * - 在 ReviewInspector 中，安装包与附加下载文件仅在「发行与下载」展示一次，与「封面与展示媒体」严格去重，且页签计数计入外部网盘链接。
 */
import { flushPromises, mount } from '@vue/test-utils'
import InspectorGameDeliverables from '../../../app/components/admin/review/inspector/InspectorGameDeliverables.vue'
import ReviewInspector from '../../../app/components/admin/review/ReviewInspector.vue'
import type { ArticleTypedContent, ContentArticleDetail, MediaSource } from '../../../app/features/content/model/article'
import type { ContentReviewDetail } from '../../../app/features/content/model/review'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function media(id: string, byteSize = 50_331_648): MediaSource {
  return {
    id,
    url: `/api/v1/media/${id}/content`,
    mimeType: 'application/zip',
    byteSize,
    durationMs: null,
    width: null,
    height: null
  }
}

type GameContent = Extract<ArticleTypedContent, { kind: 'GAME' }>

describe('InspectorGameDeliverables & ReviewInspector game integration', () => {
  it('renders a single unnamed release as a flat single-layer row without nested noise', () => {
    const content: GameContent = {
      kind: 'GAME',
      developer: '',
      engine: '',
      releaseDate: null,
      releases: [{
        id: 'r1',
        versionName: '',
        releaseDate: null,
        notes: '',
        position: 0,
        packages: [{
          id: 'p1',
          label: '',
          fileName: '20260710233716509-冬日归途-Ambient-Bound.zip',
          platform: 'WINDOWS',
          architecture: 'ANY',
          position: 0,
          source: media('901')
        }],
        links: []
      }]
    }

    const wrapper = mount(InspectorGameDeliverables, {
      props: { articleId: '88', content },
      global
    })

    const text = wrapper.text()
    expect(text).toContain('20260710233716509-冬日归途-Ambient-Bound.zip')
    expect(text).toContain('Windows')
    expect(text).not.toContain('未标注版本')
    expect(text).not.toContain('0 条')
    expect(wrapper.find('[data-testid="review-game-version-tabs"]').exists()).toBe(false)
  })

  it('auto-focuses the changed release in a multi-version revision and copies extraction codes and SHA-256 hashes', async () => {
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

    const baseline: GameContent = {
      kind: 'GAME',
      developer: '工坊',
      engine: 'Godot',
      releaseDate: '2026-10-01',
      releases: [{
        id: 'r1',
        versionName: 'v1.0.0',
        releaseDate: '2026-10-01',
        notes: '初版',
        position: 0,
        packages: [{
          id: 'p1',
          label: 'Windows 初版',
          fileName: 'v1.zip',
          platform: 'WINDOWS',
          architecture: 'X64',
          position: 0,
          source: media('101')
        }],
        links: []
      }]
    }

    const content: GameContent = {
      ...baseline,
      releases: [
        baseline.releases[0]!,
        {
          id: '',
          versionName: 'v1.1.0',
          releaseDate: '2026-12-16',
          notes: '新增第二章关卡',
          position: 1,
          packages: [],
          links: [{
            id: '',
            label: '百度网盘',
            platform: 'WINDOWS',
            host: 'pan.baidu.com',
            position: 0,
            url: 'https://pan.baidu.com/s/1game',
            downloadPolicy: 'SIGNIN',
            extractionCode: 'a8f2'
          }]
        }
      ]
    }

    const wrapper = mount(InspectorGameDeliverables, {
      props: {
        articleId: '99',
        content,
        baseline,
        media: [{
          id: '101',
          role: 'GAME_PACKAGE',
          originalFilename: 'v1.zip',
          mediaKind: 'ARCHIVE',
          mimeType: 'application/zip',
          byteSize: 50_331_648,
          sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
          status: 'READY',
          durationMs: null,
          previewUrl: '/api/v1/media/101/content',
          caption: null,
          editable: true
        }]
      },
      global
    })

    expect(wrapper.find('[data-testid="review-game-version-tabs"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('新增第二章关卡')
    expect(wrapper.get('[data-testid="review-game-link-policy-0"]').text()).toContain('登录后下载')

    await wrapper.get('[data-testid="review-game-link-copy-0"]').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('a8f2')

    // 切回 v1.0.0 并一键复制安装包 SHA-256 指纹
    await wrapper.get('[data-testid="review-game-release-tab-0"]').trigger('click')
    expect(wrapper.text()).toContain('Windows 初版')
    await wrapper.get('[data-testid="review-game-package-hash-101"]').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenLastCalledWith('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
  })

  it('deduplicates game packages inside ReviewInspector media tab, counts cloud links, and supports quick jump from overview', async () => {
    const gameArticle: ContentArticleDetail = {
      id: '963',
      authorId: '4',
      type: 'GAME',
      status: 'PUBLISHED',
      visibility: 'PUBLIC',
      title: '雪原彼岸',
      summary: '叙事冒险游戏',
      bodyHtml: '<p>正文</p>',
      rating: 'GENERAL',
      publishedAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-16T09:00:00Z',
      version: 7,
      tags: [],
      taxonomy: [],
      cover: { id: '8100', url: '/cover.png', mimeType: 'image/png', byteSize: 4096, durationMs: null, width: 800, height: 450 },
      author: null,
      stats: { views: 0, likes: 0, comments: 0, favorites: 0 },
      downloads: {
        ebookPolicy: 'ALLOW',
        ebookAllowed: true,
        resources: [
          { assetId: '8101', filename: 'Snowfield.zip', kind: 'ARCHIVE', byteSize: 52428800, policy: 'PASS', allowed: true }
        ]
      },
      content: {
        kind: 'GAME',
        developer: '工坊',
        engine: 'Godot 4.3',
        releaseDate: '2026-12-10',
        releases: [{
          id: '31',
          versionName: 'v1.2.0',
          releaseDate: '2026-12-10',
          notes: '',
          position: 0,
          packages: [{
            id: '51',
            label: 'Windows 正式版',
            fileName: 'Snowfield.zip',
            platform: 'WINDOWS',
            architecture: 'X64',
            position: 0,
            source: media('8101', 52428800)
          }],
          links: [{
            id: '61',
            label: '夸克网盘',
            platform: 'WINDOWS',
            host: 'pan.quark.cn',
            position: 0,
            url: 'https://pan.quark.cn/s/abc',
            downloadPolicy: 'REPLY',
            extractionCode: '9988'
          }]
        }]
      }
    }

    const detail: ContentReviewDetail = {
      id: '963',
      type: 'GAME',
      status: 'PUBLISHED',
      version: 7,
      createdAt: '2026-12-10T09:00:00Z',
      updatedAt: '2026-12-16T09:00:00Z',
      publishedAt: '2026-12-10T10:00:00Z',
      rejectionReason: null,
      author: { id: '4', username: 'mercury', nickname: '水银', submissionCount: 5, rejectedCount: 0 },
      pending: null,
      revision: null,
      current: gameArticle,
      proposed: null,
      media: [
        { id: '8100', role: 'COVER', originalFilename: 'cover.png', mediaKind: 'IMAGE', mimeType: 'image/png', byteSize: 4096, sha256: null, status: 'READY', durationMs: null, previewUrl: '/cover.png', caption: null, editable: true },
        { id: '8101', role: 'GAME_PACKAGE', originalFilename: 'Snowfield.zip', mediaKind: 'ARCHIVE', mimeType: 'application/zip', byteSize: 52428800, sha256: null, status: 'READY', durationMs: null, previewUrl: '/api/v1/media/8101/content', caption: 'Windows 正式版', editable: true }
      ],
      history: [],
      riskFlags: []
    }

    const wrapper = mount(ReviewInspector, {
      props: { detail, article: gameArticle, note: '' },
      global
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    // 素材计数 = 1 张封面 + 1 个安装包 + 1 条网盘外链 = 3（安装包不重复计入两次）
    expect(wrapper.get('[data-testid="review-inspector-tab-media"]').text()).toContain('3')

    // 从概览「发行版本 -> 核验资源」一键跳转至素材面板
    await wrapper.get('[data-testid="review-inspector-jump-media"]').trigger('click')
    expect(wrapper.get('[data-testid="review-inspector-tab-media"]').attributes('aria-selected')).toBe('true')
    expect(wrapper.findAll('[data-testid="review-media-download-8101"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="review-game-package-policy-8101"]').text()).toContain('有效通行证可下载')
    expect(wrapper.get('[data-testid="review-game-link-policy-0"]').text()).toContain('评论后下载')
  })
})
