import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ReviewModeratorEditor from '../../../app/components/admin/review/ReviewModeratorEditor.vue'
import type { ContentArticleDetail } from '../../../app/features/content/model/article'
import type { ContentReviewDetail } from '../../../app/features/content/model/review'
import type { ContentTaxonomyCatalog } from '../../../app/features/content/api/taxonomy'

const createTask = vi.hoisted(() => vi.fn())
vi.mock('../../../app/composables/media/useMediaUpload', () => ({
  useMediaUpload: () => ({ createTask })
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    ContentRichTextEditor: {
      props: { modelValue: String, testId: String, hiddenContent: Boolean },
      emits: ['update:modelValue'],
      template: '<div :data-testid="testId" :data-hidden-enabled="String(hiddenContent)">{{ modelValue }}</div>'
    }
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

async function pickFile(inputEl: HTMLInputElement, file: File) {
  Object.defineProperty(inputEl, 'files', { configurable: true, value: [file] })
  inputEl.dispatchEvent(new Event('change'))
  await flushPromises()
}

describe('ReviewModeratorEditor', () => {
  beforeEach(() => {
    createTask.mockReset()
    createTask.mockImplementation(() => ({
      start: vi.fn(async () => undefined),
      completion: { assetId: '9901' }
    }))
  })

  it('edits game specifications, inline package & netdisk link policies, visibility and taxonomy without duplicating packages in extra downloads', async () => {
    const fetchTaxonomy = vi.fn(async (): Promise<ContentTaxonomyCatalog> => ({
      terms: [
        { id: '17', articleType: 'GAME', key: 'rpg', nameZh: '角色扮演', nameEn: 'RPG', description: null, parentId: null, active: true, position: 0 },
        { id: '18', articleType: 'GAME', key: 'act', nameZh: '动作冒险', nameEn: 'Action', description: null, parentId: null, active: true, position: 1 }
      ]
    }))

    const gameArticle: ContentArticleDetail = {
      id: '21', authorId: '9', type: 'GAME', status: 'IN_REVIEW', visibility: 'PUBLIC',
      title: '小马独立游戏', summary: '简介', bodyHtml: '<p>介绍</p>', rating: 'GENERAL',
      publishedAt: null, updatedAt: '2026-09-27T00:00:00Z', version: 4, tags: ['同人'],
      taxonomy: [{ termId: '17', termKey: 'rpg', termNameZh: '角色扮演', termNameEn: 'RPG' }],
      downloads: {
        ebookPolicy: 'ALLOW',
        ebookAllowed: true,
        resources: [
          { assetId: '301', filename: 'luna-win.zip', kind: 'ARCHIVE', byteSize: 2048, policy: 'ALLOW', allowed: true },
          { assetId: '302', filename: 'artbook-extra.pdf', kind: 'DOCUMENT', byteSize: 1024, policy: 'PASS', allowed: true }
        ]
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
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.get('[data-testid="admin-review-body"]').attributes('data-hidden-enabled')).toBe('true')
    // 主媒体安装包 301 只在上方版本包体卡片出现一次，不重复出现在底部「附加下载文件」中；独立附件 302 归口底部
    expect(wrapper.get('[data-testid="review-download-editor"]').find('[data-testid="review-download-row-301"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="review-download-editor"]').find('[data-testid="review-download-row-302"]').exists()).toBe(true)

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
    ;(ratingSelect.element as HTMLSelectElement).value = 'TEEN'
    await ratingSelect.trigger('change')

    const visibilitySelect = wrapper.get('[data-testid="review-editor-visibility"]')
    ;(visibilitySelect.element as HTMLSelectElement).value = 'MEMBERS_ONLY'
    await visibilitySelect.trigger('change')

    await wrapper.get('[data-testid="review-editor-term-17"]').trigger('click')
    await wrapper.get('[data-testid="review-editor-term-18"]').trigger('click')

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
      rating: 'TEEN',
      visibility: 'MEMBERS_ONLY',
      taxonomyTermIds: ['18'],
      gameMetadata: {
        developer: '溯光工作室',
        engine: 'Godot 4.3',
        releaseDate: '2026-09-15'
      },
      gameReleases: [expect.objectContaining({
        releaseId: '11',
        links: [expect.objectContaining({ linkId: '501', downloadPolicy: 'REPLY' })]
      })],
      downloads: {
        resources: [
          { assetId: '301', policy: 'SIGNIN' },
          { assetId: '302', policy: 'PASS' }
        ],
        ebookPolicy: 'ALLOW'
      },
      note: '补充开发团队、调整下载门槛与分类',
      version: 4
    }))
  })

  it('allows moderators to add bilingual subtitles directly onto a video episode and configure inline download policy', async () => {
    const videoArticle: ContentArticleDetail = {
      id: '55', authorId: '9', type: 'VIDEO', status: 'PUBLISHED', visibility: 'PUBLIC',
      title: '多集动画合集', summary: '简介', bodyHtml: '<p>正文</p>', rating: 'GENERAL',
      publishedAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-27T00:00:00Z', version: 2, tags: [], taxonomy: [],
      downloads: {
        ebookPolicy: 'ALLOW',
        ebookAllowed: true,
        resources: [{ assetId: '701', filename: 'ep1.mp4', kind: 'VIDEO', byteSize: 4096, policy: 'ALLOW', allowed: true }]
      },
      cover: null, author: null, stats: { views: 0, likes: 0, comments: 0, favorites: 0 },
      content: {
        kind: 'VIDEO',
        episodes: [{
          id: '11',
          title: '第一集 初遇',
          position: 0,
          poster: null,
          source: { id: '701', url: '/media/701', mimeType: 'video/mp4', byteSize: 4096, durationMs: 120000, width: 1920, height: 1080 },
          subtitles: []
        }]
      }
    }

    const wrapper = mount(ReviewModeratorEditor, {
      props: { detail: baseDetail(videoArticle), fetchTaxonomy: async () => ({ terms: [] }) },
      global
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    await wrapper.get('[data-testid="review-video-add-subtitle-0"]').trigger('click')
    const videoFileInput = wrapper.get('[data-testid="review-editor-video-episodes"] input[type="file"]')
    expect(videoFileInput.attributes('accept')).toContain('.ass')

    // 拦截非法扩展名
    await pickFile(videoFileInput.element as HTMLInputElement, new File(['MZ'], 'bad.exe'))
    expect(createTask).not.toHaveBeenCalled()

    // 上传双语 ASS 字幕：自动推断 ASS 格式、zh-CN 语种、中英双语显示标签与首条默认开启
    await wrapper.get('[data-testid="review-video-add-subtitle-0"]').trigger('click')
    await pickFile(videoFileInput.element as HTMLInputElement, new File(['[Script Info]'], 'ep01.zh-en.双语.ass'))
    expect(createTask).toHaveBeenCalledWith(expect.any(File), 'SUBTITLE')
    expect(wrapper.find('[data-testid="review-video-subtitle-0-0"]').exists()).toBe(true)

    const epTitle = wrapper.get('[data-testid="review-video-episode-title-0"]')
    ;(epTitle.element as HTMLInputElement).value = '第一集 初遇（双语熟肉）'
    await epTitle.trigger('input')

    const noteInput = wrapper.get('[data-testid="review-editor-note"]')
    ;(noteInput.element as HTMLInputElement).value = '为第一集补传精校双语 ASS 字幕'
    await noteInput.trigger('input')

    await wrapper.get('[data-testid="review-editor-save"]').trigger('click')
    expect(wrapper.emitted('save')?.[0]?.[0]).toEqual(expect.objectContaining({
      videoEpisodes: [{
        episodeId: '11',
        title: '第一集 初遇（双语熟肉）',
        position: 0,
        videoAssetId: '701',
        posterAssetId: null,
        subtitles: [{
          assetId: '9901',
          languageTag: 'zh-CN',
          label: '中英双语',
          format: 'ASS',
          defaultSubtitle: true,
          position: 0
        }]
      }],
      downloads: {
        resources: [
          { assetId: '701', policy: 'ALLOW' },
          { assetId: '9901', policy: 'ALLOW' }
        ],
        ebookPolicy: 'ALLOW'
      }
    }))
  })

  it('allows moderators to attach LRC lyrics and fine-tune timing offset directly inside a music track', async () => {
    createTask.mockImplementation(() => ({
      start: vi.fn(async () => undefined),
      completion: { assetId: '8802' }
    }))

    const musicArticle: ContentArticleDetail = {
      id: '66', authorId: '9', type: 'MUSIC', status: 'IN_REVIEW', visibility: 'PUBLIC',
      title: '冬日印象集', summary: '', bodyHtml: '<p>专辑介绍</p>', rating: 'GENERAL',
      publishedAt: null, updatedAt: '2026-09-27T00:00:00Z', version: 1, tags: [], taxonomy: [],
      downloads: { ebookPolicy: 'ALLOW', ebookAllowed: true, resources: [] },
      cover: null, author: null, stats: { views: 0, likes: 0, comments: 0, favorites: 0 },
      content: {
        kind: 'MUSIC',
        albumTitle: '冬日印象',
        albumArtist: '奥克塔维亚',
        releaseDate: '2026-12-01',
        tracks: [{
          id: '31',
          title: '雪夜序曲',
          artist: '',
          discNumber: 1,
          trackNumber: 1,
          position: 0,
          cover: null,
          source: { id: '801', url: '/media/801', mimeType: 'audio/flac', byteSize: 8192, durationMs: 200000, width: null, height: null },
          lyrics: []
        }]
      }
    }

    const wrapper = mount(ReviewModeratorEditor, {
      props: { detail: baseDetail(musicArticle), fetchTaxonomy: async () => ({ terms: [] }) },
      global
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    await wrapper.get('[data-testid="review-music-upload-lyrics-0"]').trigger('click')
    const musicFileInput = wrapper.get('[data-testid="review-editor-music-tracks"] input[type="file"]')
    await pickFile(musicFileInput.element as HTMLInputElement, new File(['[00:01.00]Snow'], 'snow.lrc'))

    const offsetInput = wrapper.get('[data-testid="review-music-lyrics-offset-0"]')
    ;(offsetInput.element as HTMLInputElement).value = '-350'
    await offsetInput.trigger('input')

    const noteInput = wrapper.get('[data-testid="review-editor-note"]')
    ;(noteInput.element as HTMLInputElement).value = '补齐首曲 LRC 滚动歌词并校准 -350ms 时间轴'
    await noteInput.trigger('input')

    await wrapper.get('[data-testid="review-editor-save"]').trigger('click')
    expect(wrapper.emitted('save')?.[0]?.[0]).toEqual(expect.objectContaining({
      musicTracks: [{
        trackId: '31',
        title: '雪夜序曲',
        artist: '',
        discNumber: 1,
        trackNumber: 1,
        position: 0,
        audioAssetId: '801',
        coverAssetId: null,
        lyrics: [{
          languageTag: 'und',
          format: 'LRC',
          contentText: '',
          sourceAssetId: '8802',
          offsetMs: -350,
          defaultLyrics: true
        }]
      }],
      downloads: {
        resources: [
          { assetId: '801', policy: 'ALLOW' },
          { assetId: '8802', policy: 'ALLOW' }
        ],
        ebookPolicy: 'ALLOW'
      }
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
      id: '21', authorId: '9', type: 'LITERATURE', status: 'IN_REVIEW', visibility: 'PUBLIC',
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
      props: { detail: baseDetail(novelArticle), fetchChapter, fetchTaxonomy: async () => ({ terms: [] }) },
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

  it('supports editing a pending revision in place and removing individual violating chapters while keeping at least one', async () => {
    const liveNovel: ContentArticleDetail = {
      id: '33', authorId: '9', type: 'LITERATURE', status: 'PUBLISHED', visibility: 'PUBLIC',
      title: '线上旧标题', summary: '线上简介', bodyHtml: '', rating: 'GENERAL',
      publishedAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z', version: 7, tags: [], taxonomy: [],
      downloads: { ebookPolicy: 'ALLOW', ebookAllowed: true, resources: [] },
      cover: null, author: null, stats: { views: 0, likes: 0, comments: 0, favorites: 0 },
      content: {
        kind: 'LITERATURE',
        wordCount: 20,
        readingMinutes: 1,
        chapters: [
          { id: '101', title: '第一章', position: 0, wordCount: 10, publishedAt: '2026-09-01T00:00:00Z' },
          { id: '102', title: '第二章', position: 1, wordCount: 10, publishedAt: '2026-09-01T00:00:00Z' }
        ]
      }
    }
    const proposedNovel: ContentArticleDetail = {
      ...liveNovel,
      title: '修订稿标题',
      content: {
        kind: 'LITERATURE',
        wordCount: 30,
        readingMinutes: 1,
        chapters: [
          { id: '101', title: '第一章', position: 0, wordCount: 10, publishedAt: '2026-09-01T00:00:00Z' },
          { id: '102', title: '第二章（违规）', position: 1, wordCount: 10, publishedAt: '2026-09-01T00:00:00Z', bodyHtml: '<p>违规正文</p>' },
          { id: '', title: '第三章（新加）', position: 2, wordCount: 10, publishedAt: null, bodyHtml: '<p>新章初稿</p>' }
        ]
      }
    }

    const fetchChapter = vi.fn(async (_articleId: string, chapterId: string) => ({
      id: chapterId,
      title: '第一章',
      bodyHtml: '<p>第一章线上正文</p>',
      wordCount: 10
    }))

    const wrapper = mount(ReviewModeratorEditor, {
      props: {
        detail: {
          ...baseDetail(liveNovel),
          id: '33',
          status: 'PUBLISHED',
          version: 7,
          pending: 'REVISION',
          proposed: proposedNovel
        },
        fetchChapter,
        fetchTaxonomy: async () => ({ terms: [] })
      },
      global
    })
    await flushPromises()

    expect(wrapper.get('[data-testid="review-editor-title"]').attributes('value')).toBe('修订稿标题')

    const chapterSelect = wrapper.get('[data-testid="review-editor-chapter-select"]')
    ;(chapterSelect.element as HTMLSelectElement).value = '102'
    await chapterSelect.trigger('change')
    await wrapper.get('[data-testid="review-editor-chapter-remove"]').trigger('click')
    expect(wrapper.find('[data-testid="review-editor-chapter-removed-notice"]').exists()).toBe(true)

    ;(chapterSelect.element as HTMLSelectElement).value = 'pos-2'
    await chapterSelect.trigger('change')
    const chapterTitle = wrapper.get('[data-testid="review-editor-chapter-title"]')
    ;(chapterTitle.element as HTMLInputElement).value = '第三章 正式标题'
    await chapterTitle.trigger('input')

    const noteInput = wrapper.get('[data-testid="review-editor-note"]')
    ;(noteInput.element as HTMLInputElement).value = '移除违规第二章并修正新提交第三章标题'
    await noteInput.trigger('input')

    await wrapper.get('[data-testid="review-editor-save"]').trigger('click')
    expect(wrapper.emitted('save')?.[0]?.[0]).toEqual(expect.objectContaining({
      title: '修订稿标题',
      removedChapterIds: ['102'],
      chapters: [
        {
          position: 2,
          title: '第三章 正式标题',
          bodyHtml: '<p>新章初稿</p>'
        }
      ],
      version: 7
    }))
    wrapper.unmount()
  })

  it('picks author and moderator assets from the scoped media library across cover, subtitle, and extra downloads while updating inspector change summary', async () => {
    const fetchMediaLibrary = vi.fn(async (_articleId, query) => {
      if (query.scope === 'SELF') {
        return {
          items: [{
            id: '9601',
            originalFilename: 'official_fonts_pack.7z',
            kind: 'ARCHIVE' as const,
            mimeType: 'application/x-7z-compressed',
            byteSize: 8192,
            width: null,
            height: null,
            durationMs: null,
            status: 'READY' as const,
            createdAt: '2026-12-17T08:00:00Z',
            previewable: false,
            inUse: false,
            usedInArticle: false
          }]
        }
      }
      if (query.kinds?.includes('IMAGE')) {
        return {
          items: [{
            id: '9501',
            originalFilename: 'author_hd_cover.png',
            kind: 'IMAGE' as const,
            mimeType: 'image/png',
            byteSize: 4096,
            width: 1920,
            height: 1080,
            durationMs: null,
            status: 'READY' as const,
            createdAt: '2026-12-17T07:00:00Z',
            previewable: true,
            inUse: false,
            usedInArticle: false
          }]
        }
      }
      return {
        items: [{
          id: '9502',
          originalFilename: 'EP01.zh-CN.双语.ass',
          kind: 'SUBTITLE' as const,
          mimeType: 'text/x-ssa',
          byteSize: 2048,
          width: null,
          height: null,
          durationMs: null,
          status: 'READY' as const,
          createdAt: '2026-12-17T07:30:00Z',
          previewable: true,
          inUse: false,
          usedInArticle: false
        }]
      }
    })

    const fetchTaxonomy = vi.fn(async (): Promise<ContentTaxonomyCatalog> => ({
      terms: [
        { id: '10', articleType: 'VIDEO', key: 'anim', nameZh: '同人动画', nameEn: 'Animation', description: null, parentId: null, active: true, position: 0 },
        { id: '11', articleType: 'VIDEO', key: 'anim-2d', nameZh: '2D手绘', nameEn: '2D', description: null, parentId: '10', active: true, position: 1 }
      ]
    }))

    const videoArticle: ContentArticleDetail = {
      id: '88', authorId: '9', type: 'VIDEO', status: 'PUBLISHED', visibility: 'PUBLIC',
      title: '测试视频', summary: '简介', bodyHtml: '<p>正文</p>', rating: 'GENERAL',
      publishedAt: '2026-09-27T00:00:00Z', updatedAt: '2026-09-27T00:00:00Z', version: 2, tags: [],
      taxonomy: [],
      downloads: { ebookPolicy: 'ALLOW', ebookAllowed: true, resources: [] },
      cover: null, author: null, stats: { views: 0, likes: 0, comments: 0, favorites: 0 },
      content: {
        kind: 'VIDEO',
        episodes: [{
          id: '11',
          title: '第一集',
          position: 0,
          poster: null,
          source: { id: '701', url: '/media/701', mimeType: 'video/mp4', byteSize: 4096, durationMs: 60000, width: 1920, height: 1080 },
          subtitles: []
        }]
      }
    }

    const wrapper = mount(ReviewModeratorEditor, {
      attachTo: document.body,
      props: { detail: { ...baseDetail(videoArticle), id: '88', status: 'PUBLISHED', version: 2 }, fetchTaxonomy, fetchMediaLibrary },
      global: {
        stubs: {
          ...global.stubs,
          MediaAssetPreview: {
            props: ['asset'],
            template: '<div>{{ asset.originalFilename }}</div>'
          }
        }
      }
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    // 0. 未打开选图弹窗时，不挂载 MediaAssetLibraryDialog 实例
    expect(document.body.querySelector('[data-testid="media-asset-library-dialog"]')).toBeNull()

    // 1. 右栏封面卡从原作者媒体库选图
    await wrapper.get('[data-testid="review-cover-pick-library"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(document.body.style.overflow).toBe('hidden')
    document.body.querySelector<HTMLElement>('[data-testid="media-library-item-9501"]')?.click()
    await flushPromises()
    document.body.querySelector<HTMLElement>('[data-testid="media-library-confirm"]')?.click()
    await flushPromises()
    expect(document.body.style.overflow).toBe('')
    expect(document.body.querySelector('[data-testid="media-asset-library-dialog"]')).toBeNull()
    expect(wrapper.find('[data-testid="review-cover-clear"]').exists()).toBe(true)

    // 2. 视频分集从原作者媒体库补挂双语 ASS 字幕（自动推断语种与双语标签）
    await wrapper.get('[data-testid="review-video-add-subtitle-library-0"]').trigger('click')
    await flushPromises()
    document.body.querySelector<HTMLElement>('[data-testid="media-library-item-9502"]')?.click()
    await flushPromises()
    document.body.querySelector<HTMLElement>('[data-testid="media-library-confirm"]')?.click()
    await flushPromises()

    // 3. 底部附加下载面板打开媒体库，切换到「我的工作媒体库 (SELF)」选取字体包
    await wrapper.get('[data-testid="review-download-add-library"]').trigger('click')
    await flushPromises()
    document.body.querySelector<HTMLElement>('[data-testid="media-library-scope-SELF"]')?.click()
    await flushPromises()
    document.body.querySelector<HTMLElement>('[data-testid="media-library-item-9601"]')?.click()
    await flushPromises()
    document.body.querySelector<HTMLElement>('[data-testid="media-library-confirm"]')?.click()
    await flushPromises()

    // 4. 右栏层次化分类与显式「+」添加标签按钮，以及未填修订说明时的明确阻塞提示
    await wrapper.get('[data-testid="review-editor-term-11"]').trigger('click')
    const tagField = wrapper.get('[data-testid="review-editor-tag-input"]')
    ;(tagField.element as HTMLInputElement).value = '熟肉补档'
    await tagField.trigger('input')
    await wrapper.get('[data-testid="review-editor-tag-add"]').trigger('click')

    expect(wrapper.get('[data-testid="review-editor-change-summary"]').text()).toContain('封面')
    expect(wrapper.get('[data-testid="review-editor-save-hint"]').text()).toContain('修订说明')

    const noteInput = wrapper.get('[data-testid="review-editor-note"]')
    ;(noteInput.element as HTMLInputElement).value = '从原作者与工作媒体库补挂封面、双语字幕与字体包'
    await noteInput.trigger('input')

    await wrapper.get('[data-testid="review-editor-save"]').trigger('click')
    expect(wrapper.emitted('save')?.[0]?.[0]).toEqual(expect.objectContaining({
      coverAssetId: '9501',
      tags: ['熟肉补档'],
      taxonomyTermIds: ['11'],
      videoEpisodes: [
        expect.objectContaining({
          videoAssetId: '701',
          subtitles: [
            expect.objectContaining({
              assetId: '9502',
              languageTag: 'zh-CN',
              format: 'ASS'
            })
          ]
        })
      ],
      downloads: {
        ebookPolicy: 'ALLOW',
        resources: [
          { assetId: '9501', policy: 'ALLOW' },
          { assetId: '701', policy: 'ALLOW' },
          { assetId: '9502', policy: 'ALLOW' },
          { assetId: '9601', policy: 'ALLOW' }
        ]
      }
    }))
    wrapper.unmount()
  })
})
