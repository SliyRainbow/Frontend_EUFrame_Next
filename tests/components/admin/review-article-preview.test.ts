/**
 * 审核台左栏：只放读者将来看到的作品本身。视频、音乐的门面是前台的播放器（视频带字幕、音乐带滚动歌词），
 * 其它类型是完整的封面；标题、简介、标签与分集在右栏，左栏不再各自列一份。
 * 门面放在底色上，白底卡片只装内容（图集、游戏文件、小说章节与正文）。
 */
import { flushPromises, mount } from '@vue/test-utils'
import ReviewArticlePreview from '../../../app/components/admin/review/ReviewArticlePreview.vue'
import type {
  ArticleTypedContent,
  ContentArticleDetail,
  MediaSource,
  MusicTrack,
  VideoEpisode
} from '../../../app/features/content/model/article'

// 播放器是异步加载的：测试结束就卸载，晚到的加载见到已卸载会直接放弃，不会在桩件撤掉后去跑真的播放器

// 播放器拿到的是本页取下来的字幕（真正的取法见 tests/unit/media-file.test.ts），这里换成看得出原地址的 blob 地址
vi.mock('../../../app/features/media/api/files', async importOriginal => ({
  ...await importOriginal<typeof import('../../../app/features/media/api/files')>(),
  loadSubtitleBlobUrl: vi.fn(async (url: string) => `blob:${url}`)
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

interface MockArtplayer {
  url: string
  option: { subtitle?: { url?: string } }
  subtitle: { switch: ReturnType<typeof vi.fn> }
  switchUrl: ReturnType<typeof vi.fn>
}
const lastPlayer = () => (globalThis as Record<string, unknown>).__lastMockArtplayer as MockArtplayer

function media(id: string, url: string, mimeType = 'application/octet-stream'): MediaSource {
  return { id, url, mimeType, byteSize: 1, durationMs: null, width: null, height: null }
}

function article(content: ArticleTypedContent, overrides: Partial<ContentArticleDetail> = {}): ContentArticleDetail {
  return {
    id: '5', authorId: '9', type: content.kind, status: 'IN_REVIEW', visibility: 'PUBLIC', title: '送审作品', summary: '简介',
    bodyHtml: '<p>正文</p>', rating: 'GENERAL', publishedAt: null, updatedAt: '2026-09-27T00:00:00Z', version: 1, tags: ['标签'], taxonomy: [],
    cover: media('cover', '/cover.jpg', 'image/jpeg'), author: null, stats: { views: 0, likes: 0, comments: 0, favorites: 0 },
    content, ...overrides
  }
}

function episode(index: number, overrides: Partial<VideoEpisode> = {}): VideoEpisode {
  return {
    id: `e${index}`, title: `第 ${index} 集`, position: index, poster: null,
    source: media(`v${index}`, `/video/${index}.mp4`, 'video/mp4'),
    subtitles: [{ id: `s${index}`, languageTag: 'zh-CN', label: '中文', format: 'ASS', defaultSubtitle: false, source: media(`sub${index}`, `/subs/${index}.ass`) }],
    ...overrides
  }
}

function track(index: number, lyrics: string | null): MusicTrack {
  return {
    id: `t${index}`, title: `第 ${index} 首`, artist: '歌手', discNumber: 1, trackNumber: index, position: index,
    source: media(`a${index}`, `/audio/${index}.mp3`, 'audio/mpeg'), cover: null,
    lyrics: lyrics ? [{ id: `l${index}`, languageTag: 'zh-CN', format: 'PLAIN', contentText: lyrics, source: null, offsetMs: 0, defaultLyrics: true }] : []
  }
}

describe('ReviewArticlePreview', () => {
  it('plays the chosen episode in the site player with its subtitles and docks a compact anthology bar under multi-episode players', async () => {
    const wrapper = mount(ReviewArticlePreview, {
      props: {
        article: article({ kind: 'VIDEO', episodes: [episode(1), episode(2), episode(3), episode(4), episode(5)] }),
        episode: 0
      },
      global
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    // 审核台的预览不带弹幕输入栏；多集选集紧贴左栏播放器底部一体呈现，标题与分类标签保持在右栏
    expect(wrapper.find('[data-testid="video-player-panel"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="danmaku-input-bar"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="review-article-title"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="review-episodes"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="review-episodes-expand"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="artplayer-container"]').attributes('style')).toContain('max-height')
    const art = lastPlayer()
    expect(art.url).toBe('/video/1.mp4')
    expect(art.subtitle.switch).toHaveBeenCalledWith('blob:/subs/1.ass', expect.objectContaining({ type: 'ass' }))

    // 点击左栏选集栏第二集或下一集按钮：同一个播放器平滑切换片源与字幕，并把舞台带回视野
    const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')
    const episodeItems = wrapper.get('[data-testid="review-episodes"]').findAll('[data-testid="video-episode-item"]')
    expect(episodeItems).toHaveLength(5)
    await episodeItems[1]!.trigger('click')
    await flushPromises()
    expect(wrapper.emitted('update:episode')).toEqual([[1]])
    expect(art.switchUrl).toHaveBeenCalledWith('/video/2.mp4')
    expect(art.subtitle.switch).toHaveBeenLastCalledWith('blob:/subs/2.ass', expect.objectContaining({ type: 'ass' }))
    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'nearest' }))

    await wrapper.get('[data-testid="review-episode-next"]').trigger('click')
    await flushPromises()
    expect(art.switchUrl).toHaveBeenLastCalledWith('/video/3.mp4')
    scrollIntoView.mockRestore()

    // 单集视频不渲染多余选集栏
    const single = mount(ReviewArticlePreview, {
      props: { article: article({ kind: 'VIDEO', episodes: [episode(1)] }) },
      global
    })
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(single.find('[data-testid="review-episodes"]').exists()).toBe(false)
  })

  it('says which file is missing instead of a blank player', () => {
    const wrapper = mount(ReviewArticlePreview, {
      props: { article: article({ kind: 'VIDEO', episodes: [episode(1, { source: media('v1', '') })] }) },
      global
    })

    expect(wrapper.find('[data-testid="video-player-panel"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('文件 #v1 已不可用')
  })

  it('plays music in the site player and leaves track switching to its own queue', async () => {
    const wrapper = mount(ReviewArticlePreview, {
      props: { article: article({ kind: 'MUSIC', albumTitle: '专辑', albumArtist: '歌手', releaseDate: null, tracks: [track(1, '第一首的歌词'), track(2, null)] }) },
      global
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="music-player"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="music-lyrics-panel"]').text()).toContain('第一首的歌词')
    // 不再在内容区另列一份曲目
    expect(wrapper.findAll('[data-testid^="review-music-track"]')).toHaveLength(0)

    await wrapper.get('[data-testid="music-queue-toggle"]').trigger('click')
    await wrapper.get('[data-testid="music-track-queue"]').findAll('li > button')[1]!.trigger('click')
    await flushPromises()
    // 第二首没有歌词：不拿第一首的顶上，而是回退展示无歌词纯音乐提示
    expect(wrapper.get('[data-testid="music-lyrics-panel"]').text()).not.toContain('第一首的歌词')
    expect(wrapper.find('[data-testid="music-lyrics-empty"]').exists()).toBe(true)
  })

  it('renders game and literature signature stages independently above the body card and shows download policies', async () => {
    const wrapper = mount(ReviewArticlePreview, {
      props: {
        article: article({
          kind: 'GAME',
          developer: '溯光工作室',
          engine: 'Godot',
          releaseDate: '2026-09-01',
          releases: [{
            id: 'r1',
            versionName: 'v1.0.0',
            releaseDate: '2026-09-01',
            notes: '首发版',
            position: 0,
            packages: [{
              id: 'p1',
              label: 'Windows 本体',
              fileName: 'game.zip',
              platform: 'WINDOWS',
              architecture: 'X64',
              position: 0,
              source: media('pkg1', '/media/pkg1.zip', 'application/zip')
            }],
            links: [{
              id: 'l1',
              label: '百度网盘',
              platform: 'WINDOWS',
              host: 'pan.baidu.com',
              position: 0,
              url: 'https://pan.baidu.com/s/1abc',
              downloadPolicy: 'REPLY',
              extractionCode: '8888'
            }]
          }],
          media: [{
            position: 0,
            label: '实机画面',
            source: media('shot1', '/media/shot1.jpg', 'image/jpeg')
          }]
        }, {
          bodyHtml: '<p>介绍</p><div data-hide="signin"><p>隐藏补充说明</p></div>',
          downloads: {
            ebookPolicy: 'ALLOW',
            ebookAllowed: true,
            resources: [{
              assetId: 'pkg1',
              filename: 'game.zip',
              kind: 'ARCHIVE',
              byteSize: 1024,
              policy: 'SIGNIN',
              allowed: true
            }]
          }
        })
      },
      global
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="review-cover"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="review-article-title"]').exists()).toBe(false)
    const stage = wrapper.get('[data-testid="review-article-stage"]')
    const card = wrapper.get('[data-testid="review-article-card"]')
    expect(stage.find('[data-testid="review-game-preview"]').exists()).toBe(true)
    expect(stage.find('[data-testid="review-game-showcase"]').exists()).toBe(true)
    // 游戏安装包与网盘资源已统一收口至右栏「素材」页签，左栏不再重复渲染文件下载列表
    expect(stage.find('[data-testid="review-game-resources"]').exists()).toBe(false)
    expect(card.find('[data-testid="review-game-preview"]').exists()).toBe(false)
    expect(card.get('[data-testid="review-article-body"]').find('[data-hide="signin"]').exists()).toBe(true)

    // 无实机展映媒体的游戏作品不渲染空置顶部舞台块，直接进入正文卡片
    const plainGameWrapper = mount(ReviewArticlePreview, {
      props: { article: article({ kind: 'GAME', developer: '', engine: '', releaseDate: null, releases: [], media: [] }) },
      global
    })
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(plainGameWrapper.find('[data-testid="review-game-preview"]').exists()).toBe(false)
    expect(plainGameWrapper.find('[data-testid="review-article-card"]').exists()).toBe(true)

    const novelWrapper = mount(ReviewArticlePreview, {
      props: { article: article({ kind: 'LITERATURE', wordCount: 1200, readingMinutes: 3, chapters: [] }) },
      global
    })
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(novelWrapper.find('[data-testid="review-cover"]').exists()).toBe(false)
    expect(novelWrapper.get('[data-testid="review-article-stage"]').find('[data-testid="review-literature-preview"]').exists()).toBe(true)
    expect(novelWrapper.get('[data-testid="review-literature-foreword"]').text()).toContain('正文')
    expect(novelWrapper.find('[data-testid="review-article-card"]').exists()).toBe(false)
  })

  it('keeps the player off the content card, which only holds the body', async () => {
    const wrapper = mount(ReviewArticlePreview, {
      props: { article: article({ kind: 'VIDEO', episodes: [episode(1)] }) },
      global
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    const card = wrapper.get('[data-testid="review-article-card"]')
    expect(wrapper.find('[data-testid="video-player-panel"]').exists()).toBe(true)
    expect(card.find('[data-testid="video-player-panel"]').exists()).toBe(false)
    expect(card.get('[data-testid="review-article-body"]').text()).toContain('正文')
  })

  it('starts gallery previews directly with an independent gallery stage above the body card and hides empty media stages across types', async () => {
    const wrapper = mount(ReviewArticlePreview, {
      props: {
        article: article({
          kind: 'GALLERY',
          layoutStyle: 'MASONRY',
          images: [{
            id: 'g1',
            position: 0,
            title: '插画',
            caption: '',
            altText: '',
            source: media('img1', '/gallery/1.jpg', 'image/jpeg'),
            thumbnail: null
          }]
        })
      },
      global
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="review-cover"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="review-article-stage"]').find('[data-testid="gallery-image-collection"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="review-article-card"]').find('[data-testid="gallery-image-collection"]').exists()).toBe(false)

    // 无曲目、无视频分集、无图集图片时均不渲染空占位框，直接展示正文卡片
    const emptyMusic = mount(ReviewArticlePreview, {
      props: { article: article({ kind: 'MUSIC', albumTitle: '', albumArtist: '', releaseDate: null, tracks: [] }) },
      global
    })
    expect(emptyMusic.get('[data-testid="review-article-stage"]').element.children).toHaveLength(0)
    expect(emptyMusic.get('[data-testid="review-article-card"]').text()).toContain('正文')

    const emptyVideo = mount(ReviewArticlePreview, {
      props: { article: article({ kind: 'VIDEO', episodes: [] }) },
      global
    })
    expect(emptyVideo.get('[data-testid="review-article-stage"]').element.children).toHaveLength(0)

    const emptyGallery = mount(ReviewArticlePreview, {
      props: { article: article({ kind: 'GALLERY', layoutStyle: 'MASONRY', images: [] }) },
      global
    })
    expect(emptyGallery.get('[data-testid="review-article-stage"]').element.children).toHaveLength(0)
  })
})
