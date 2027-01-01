import { flushPromises, mount } from '@vue/test-utils'
import {
  createContentDraft,
  createGameDownloadLink,
  createGamePackage,
  createGameRelease,
  createGameShowcaseMedia,
  createLiteratureChapter,
  createMusicTrack,
  createVideoEpisode,
  createVideoSubtitle
} from '../../../app/features/content/model/draft'
import ContentEditorShell from '../../../app/components/content/editor/ContentEditorShell.vue'
import { defaultPublicSettings, normalizePublicSettings, useSiteSettings } from '../../../app/composables/system/useSiteSettings'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    UMdSelect: { props: ['modelValue', 'options', 'label'], template: '<button type="button" role="combobox">{{ label }}</button>' },
    ClientOnly: { template: '<div><slot /></div>' },
    ContentRichTextEditor: { props: ['modelValue'], template: '<textarea :value="modelValue" />' },
    MediaAssetField: {
      props: ['modelValue', 'testId'],
      emits: ['update:modelValue'],
      template: '<div :data-testid="testId"><button data-testid="media-asset-library" @click="$emit(\'update:modelValue\', \'123456789012345678\')">library</button></div>'
    }
  }
}

describe('ContentEditorShell', () => {
  it('builds and saves a VIDEO draft from the primary editor interactions', async () => {
    const createArticle = vi.fn(async payload => ({ articleId: '81', version: 0, replayed: false, payload }))
    const saved = createContentDraft('VIDEO')
    saved.id = '81'
    saved.title = 'Launch video'
    saved.video.episodes.push({
      ...createVideoEpisode(), episodeId: '91', title: 'Opening', videoAssetId: '123456789012345678'
    })
    const fetchArticle = vi.fn(async () => saved)
    const wrapper = mount(ContentEditorShell, {
      props: {
        initialDraft: createContentDraft('VIDEO'),
        serviceOverrides: { createArticle, fetchArticle, uuidFactory: () => 'video-key' }
      },
      global
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    await wrapper.get('[data-testid="content-title-input"]').setValue('Launch video')
    await wrapper.get('[data-testid="video-empty-add"]').trigger('click')
    await wrapper.get('[data-testid="video-episode-0"] input').setValue('Opening')
    await wrapper.get('[data-testid="video-asset-0"] [data-testid="media-asset-library"]').trigger('click')
    await wrapper.get('[data-testid="editor-save"]').trigger('click')
    await flushPromises()

    expect(createArticle).toHaveBeenCalledWith(expect.objectContaining({
      type: 'VIDEO',
      title: 'Launch video',
      video: { episodes: [expect.objectContaining({ title: 'Opening', videoAssetId: '123456789012345678' })] }
    }), 'video-key', expect.any(Object))
    expect(wrapper.emitted('saved')?.[0]).toEqual(['81'])
  })

  it('saves a GALLERY draft and routes images dropped into the description to the gallery area', async () => {
    const addFiles = vi.fn()
    const createArticle = vi.fn(async () => ({ articleId: '82', version: 0, replayed: false }))
    const saved = createContentDraft('GALLERY')
    saved.id = '82'
    saved.title = '同人图集'
    saved.gallery.images = [{ imageId: '5', assetId: '301', title: '', caption: '', altText: '' }]
    const wrapper = mount(ContentEditorShell, {
      props: {
        initialDraft: createContentDraft('GALLERY'),
        serviceOverrides: { createArticle, fetchArticle: vi.fn(async () => saved), uuidFactory: () => 'gallery-key' }
      },
      global: {
        stubs: {
          ...global.stubs,
          ContentRichTextEditor: {
            props: ['modelValue', 'images'],
            emits: ['update:modelValue', 'image-files'],
            template: '<div data-testid="body-stub" :data-images="images"><button data-testid="drop-image" @click="$emit(\'image-files\', [\'dropped.png\'])">drop</button></div>'
          },
          GalleryImageEditor: {
            props: ['images', 'layout', 'coverAssetId', 'issues'],
            emits: ['update:images'],
            methods: { addFiles },
            template: '<button data-testid="gallery-stub-add" @click="$emit(\'update:images\', [{ assetId: \'301\', title: \'\', caption: \'\', altText: \'\' }])">add</button>'
          }
        }
      }
    })

    expect(wrapper.get('[data-testid="body-stub"]').attributes('data-images')).toBe('forbid')
    await wrapper.get('[data-testid="drop-image"]').trigger('click')
    expect(addFiles).toHaveBeenCalledWith(['dropped.png'], 'description')

    await wrapper.get('[data-testid="content-title-input"]').setValue('同人图集')
    await wrapper.get('[data-testid="gallery-stub-add"]').trigger('click')
    await wrapper.get('[data-testid="editor-save"]').trigger('click')
    await flushPromises()

    expect(createArticle).toHaveBeenCalledWith(expect.objectContaining({
      type: 'GALLERY',
      gallery: { layout: 'MASONRY', images: [expect.objectContaining({ imageAssetId: '301', position: 0 })] }
    }), 'gallery-key', expect.any(Object))
  })

  it('checks GAME cloud-drive links against the site whitelist before saving', async () => {
    const { settings } = useSiteSettings()
    settings.value = normalizePublicSettings({ content: { downloadLinkHosts: ['pan.baidu.com'] } })
    try {
      const createArticle = vi.fn(async () => ({ articleId: '83', version: 0, replayed: false }))
      const saved = createContentDraft('GAME')
      saved.id = '83'
      const wrapper = mount(ContentEditorShell, {
        props: {
          initialDraft: createContentDraft('GAME'),
          serviceOverrides: { createArticle, fetchArticle: vi.fn(async () => saved), uuidFactory: () => 'game-key' }
        },
        global
      })
      await vi.dynamicImportSettled()
      await flushPromises()

      expect(wrapper.get('[data-testid="game-supported-hosts"]').text()).toContain('百度网盘')
      await wrapper.get('[data-testid="content-title-input"]').setValue('星之旅途')
      await wrapper.get('[data-testid="game-add-link-0"]').trigger('click')
      await wrapper.get('[data-testid="game-link-label-0-0"]').setValue('备用')
      await wrapper.get('[data-testid="game-link-url-0-0"]').setValue('https://mega.nz/file/abc')
      await wrapper.get('[data-testid="editor-save"]').trigger('click')
      await flushPromises()

      expect(createArticle).not.toHaveBeenCalled()
      expect(wrapper.get('[data-testid="game-link-0-0"]').text()).toContain('暂不支持这个网站的链接')

      await wrapper.get('[data-testid="game-link-url-0-0"]').setValue('https://pan.baidu.com/s/1abc')
      await wrapper.get('[data-testid="editor-save"]').trigger('click')
      await flushPromises()

      expect(createArticle).toHaveBeenCalledWith(expect.objectContaining({
        type: 'GAME',
        game: expect.objectContaining({
          releases: [expect.objectContaining({
            position: 0, packages: [],
            links: [{ label: '备用', url: 'https://pan.baidu.com/s/1abc', downloadPolicy: 'ALLOW', extractionCode: '', platform: 'OTHER', position: 0 }]
          })]
        })
      }), 'game-key', expect.any(Object))
    } finally {
      settings.value = defaultPublicSettings()
    }
  })

  it('shows validation feedback and does not submit an empty MUSIC work', async () => {
    const createArticle = vi.fn()
    const wrapper = mount(ContentEditorShell, {
      props: { initialDraft: createContentDraft('MUSIC'), serviceOverrides: { createArticle } },
      global
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    await wrapper.get('[data-testid="editor-submit"]').trigger('click')
    await flushPromises()

    expect(createArticle).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="editor-error"]').text()).toContain('请检查必填项')
    expect(wrapper.find('[data-testid="music-empty-add"]').exists()).toBe(true)
  })

  it('offers reload after a committed save cannot be refreshed, keeping local text available to copy', async () => {
    const draft = createContentDraft('VIDEO')
    draft.title = 'Local work'
    draft.video.episodes.push({ ...createVideoEpisode(), title: 'Opening', videoAssetId: '101' })
    const saved = structuredClone(draft)
    saved.id = '81'
    saved.video.episodes[0]!.episodeId = '91'
    const createArticle = vi.fn(async () => ({ articleId: '81', version: 0, replayed: false }))
    const fetchArticle = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(saved)
    const wrapper = mount(ContentEditorShell, {
      props: { initialDraft: draft, serviceOverrides: { createArticle, fetchArticle } }, global
    })
    await wrapper.get('[data-testid="editor-save"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="editor-conflict"]').text()).toContain('作品已保存')
    expect(wrapper.get('[data-testid="editor-save"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('fieldset').attributes('disabled')).toBeUndefined()
    await wrapper.get('[data-testid="editor-conflict"] button').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="editor-conflict"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="editor-save"]').attributes('disabled')).toBeUndefined()
    expect(createArticle).toHaveBeenCalledTimes(1)
  })

  it('writes a novel with its chapters and saves them together with the work', async () => {
    const createArticle = vi.fn(async () => ({ articleId: '90', version: 0, replayed: false }))
    const saved = createContentDraft('LITERATURE', { firstChapterTitle: '第 1 章' })
    saved.id = '90'
    const wrapper = mount(ContentEditorShell, {
      props: {
        initialDraft: createContentDraft('LITERATURE', { firstChapterTitle: '第 1 章' }),
        serviceOverrides: { createArticle, fetchArticle: vi.fn(async () => saved), uuidFactory: () => 'novel-key' }
      },
      global: {
        stubs: {
          ...global.stubs,
          ContentRichTextEditor: {
            props: ['modelValue', 'testId'],
            emits: ['update:modelValue'],
            template: '<textarea :data-testid="testId" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />'
          }
        }
      }
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    // 类型专有的媒体区换成了章节编辑：新小说自带第一章
    expect(wrapper.find('[data-testid="literature-chapters-editor"]').exists()).toBe(true)
    await wrapper.get('[data-testid="content-title-input"]').setValue('长篇')
    await wrapper.get('[data-testid="literature-chapter-title-input"]').setValue('第 1 章 初见')
    await wrapper.get('[data-testid="literature-chapter-body-input"]').setValue('<p>正文</p>')
    await wrapper.get('[data-testid="editor-save"]').trigger('click')
    await flushPromises()

    expect(createArticle).toHaveBeenCalledWith(expect.objectContaining({
      type: 'LITERATURE',
      title: '长篇',
      literature: { chapters: [{ title: '第 1 章 初见', bodyHtml: '<p>正文</p>' }] }
    }), 'novel-key', expect.any(Object))
  })

  it('keeps the form editable while saving a draft and displays the last-saved timestamp', async () => {
    window.localStorage.clear()
    let finishSave!: () => void
    const createArticle = vi.fn(() => new Promise<{ articleId: string, version: number, replayed: boolean }>((resolve) => {
      finishSave = () => resolve({ articleId: '91', version: 0, replayed: false })
    }))
    const saved = createContentDraft('GALLERY')
    saved.id = '91'
    saved.title = 'Non-blocking title'
    const wrapper = mount(ContentEditorShell, {
      props: {
        initialDraft: createContentDraft('GALLERY'),
        serviceOverrides: { createArticle, fetchArticle: vi.fn(async () => saved), autosave: false, storageScope: 'tester' }
      },
      global
    })

    await wrapper.get('[data-testid="content-title-input"]').setValue('Non-blocking title')
    await wrapper.get('[data-testid="editor-save"]').trigger('click')
    await flushPromises()

    // Fieldset must remain unlocked while saving a draft
    expect(wrapper.get('fieldset').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('fieldset').attributes('inert')).toBeUndefined()
    expect(wrapper.get('[data-testid="editor-dirty-state"]').text()).toContain('正在保存')

    finishSave()
    await flushPromises()

    expect(wrapper.get('[data-testid="editor-dirty-state"]').text()).toContain('所有更改已保存')
    expect(wrapper.get('[data-testid="editor-last-saved"]').text()).toMatch(/已保存于 \d{2}:\d{2}/)
    window.localStorage.clear()
  })

  it('triggers draft save on Ctrl+S and Cmd+S and prevents default browser save', async () => {
    window.localStorage.clear()
    const createArticle = vi.fn(async () => ({ articleId: '92', version: 0, replayed: false }))
    const updateArticle = vi.fn(async () => ({ articleId: '92', version: 1, replayed: false }))
    let currentVersion = 0
    const fetchArticle = vi.fn(async () => {
      const next = createContentDraft('GALLERY')
      next.id = '92'
      next.version = currentVersion
      next.title = 'Shortcut work'
      return next
    })
    const wrapper = mount(ContentEditorShell, {
      props: {
        initialDraft: createContentDraft('GALLERY'),
        serviceOverrides: { createArticle, updateArticle, fetchArticle, autosave: false, storageScope: 'tester' }
      },
      global
    })

    await wrapper.get('[data-testid="content-title-input"]').setValue('Shortcut work')
    const ctrlEvent = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, cancelable: true })
    window.dispatchEvent(ctrlEvent)
    await flushPromises()

    expect(ctrlEvent.defaultPrevented).toBe(true)
    expect(createArticle).toHaveBeenCalledTimes(1)

    currentVersion = 1
    const cmdEvent = new KeyboardEvent('keydown', { key: 'S', metaKey: true, cancelable: true })
    window.dispatchEvent(cmdEvent)
    await flushPromises()

    expect(cmdEvent.defaultPrevented).toBe(true)
    expect(updateArticle).toHaveBeenCalledTimes(1)
    window.localStorage.clear()
  })

  it('flushes local backup on pagehide and renders recovery banner with restore and discard actions', async () => {
    window.localStorage.clear()
    const firstWrapper = mount(ContentEditorShell, {
      props: {
        initialDraft: createContentDraft('GALLERY'),
        serviceOverrides: { autosave: false, localBackupDelayMs: 60_000, storageScope: 'tester' }
      },
      global
    })

    await firstWrapper.get('[data-testid="content-title-input"]').setValue('Recovered draft title')
    window.dispatchEvent(new Event('pagehide'))
    firstWrapper.unmount()

    const stored = window.localStorage.getItem('euframe:creator-draft:v1:tester:new:GALLERY')
    expect(stored).toContain('Recovered draft title')

    // Remounting shows the recovery banner; Restore applies the local draft
    const secondWrapper = mount(ContentEditorShell, {
      props: {
        initialDraft: createContentDraft('GALLERY'),
        serviceOverrides: { autosave: false, storageScope: 'tester' }
      },
      global
    })
    expect(secondWrapper.get('[data-testid="editor-recovery-banner"]').text()).toContain('本地草稿备份')
    await secondWrapper.get('[data-testid="editor-recovery-restore"]').trigger('click')
    await flushPromises()

    expect(secondWrapper.find('[data-testid="editor-recovery-banner"]').exists()).toBe(false)
    expect((secondWrapper.get('[data-testid="content-title-input"]').element as HTMLInputElement).value).toBe('Recovered draft title')
    secondWrapper.unmount()

    // Remounting again with a backup and clicking Discard removes it without changing the form
    const thirdWrapper = mount(ContentEditorShell, {
      props: {
        initialDraft: createContentDraft('GALLERY'),
        serviceOverrides: { autosave: false, storageScope: 'tester' }
      },
      global
    })
    expect(thirdWrapper.find('[data-testid="editor-recovery-banner"]').exists()).toBe(true)
    await thirdWrapper.get('[data-testid="editor-recovery-discard"]').trigger('click')
    await flushPromises()

    expect(thirdWrapper.find('[data-testid="editor-recovery-banner"]').exists()).toBe(false)
    expect((thirdWrapper.get('[data-testid="content-title-input"]').element as HTMLInputElement).value).toBe('')
    expect(window.localStorage.getItem('euframe:creator-draft:v1:tester:new:GALLERY')).toBeNull()
    window.localStorage.clear()
  })

  it('opens and closes the formatted draft preview dialog with unsaved title, static tags, and sanitized HTML without calling save or submit', async () => {
    const createArticle = vi.fn(async () => ({ articleId: '99', version: 0, replayed: false }))
    const updateArticle = vi.fn(async () => ({ articleId: '99', version: 1, replayed: false }))
    const draft = createContentDraft('VIDEO')
    draft.summary = 'Unsaved summary line'
    draft.tags = ['  Sci-Fi ', 'sci-fi', 'Trailer']
    draft.bodyHtml = '<p><strong>Bold intro</strong></p><script>window.__xss = 1</script><div data-hide="signin"><p>Members bonus</p></div>'
    draft.video.episodes.push({
      ...createVideoEpisode(),
      title: 'Pilot',
      subtitles: [
        { ...createVideoSubtitle([]), assetId: '201', label: '中文' },
        { ...createVideoSubtitle([]), assetId: '202', languageTag: 'en', label: 'English' }
      ]
    })

    const wrapper = mount(ContentEditorShell, {
      props: {
        initialDraft: draft,
        serviceOverrides: { createArticle, updateArticle, autosave: false }
      },
      attachTo: document.body,
      global
    })

    try {
      await wrapper.get('[data-testid="content-title-input"]').setValue('Unsaved Preview Title')
      expect(wrapper.get('[data-testid="editor-preview"]').attributes('disabled')).toBeUndefined()

      await wrapper.get('[data-testid="editor-preview"]').trigger('click')
      await vi.dynamicImportSettled()
      await flushPromises()

      const dialog = document.querySelector('[data-testid="editor-preview-dialog"]')
      expect(dialog).not.toBeNull()
      expect(dialog?.querySelector('[data-testid="editor-preview-title"]')?.textContent?.trim()).toBe('Unsaved Preview Title')
      expect(dialog?.querySelector('[data-testid="editor-preview-summary"]')?.textContent?.trim()).toBe('Unsaved summary line')

      // Tags are normalized (deduplicated/trimmed) and rendered as static non-navigating pills
      const tagsContainer = dialog?.querySelector('[data-testid="editor-preview-tags"]')
      expect(tagsContainer?.querySelectorAll('a').length).toBe(0)
      const tagTexts = Array.from(tagsContainer?.querySelectorAll('span') ?? []).map(el => el.textContent?.trim())
      expect(tagTexts).toEqual(['#Sci-Fi', '#Trailer'])

      // Body HTML is sanitized (no script tag) and reveals hidden rules
      const bodyEl = dialog?.querySelector('[data-testid="editor-preview-body"]')
      expect(bodyEl?.querySelector('script')).toBeNull()
      expect(bodyEl?.querySelector('strong')?.textContent).toBe('Bold intro')
      expect(bodyEl?.textContent).toContain('Members bonus')

      // Video episode title and subtitle count appear in the type-specific summary
      const typeSection = dialog?.querySelector('[data-testid="editor-preview-type-section"]')
      expect(typeSection?.textContent).toContain('Pilot')
      expect(typeSection?.textContent).toContain('2 条字幕')

      // Close preview via action button
      dialog?.querySelector<HTMLButtonElement>('[data-testid="editor-preview-close"]')?.click()
      await flushPromises()
      expect(document.querySelector('[data-testid="editor-preview-dialog"]')).toBeNull()

      // Preview never calls save or submit APIs
      expect(createArticle).not.toHaveBeenCalled()
      expect(updateArticle).not.toHaveBeenCalled()
    } finally {
      wrapper.unmount()
    }
  })

  it('handles untitled/empty drafts gracefully in preview without triggering validation', async () => {
    const createArticle = vi.fn(async () => ({ articleId: '100', version: 0, replayed: false }))
    const wrapper = mount(ContentEditorShell, {
      props: {
        initialDraft: createContentDraft('MUSIC'),
        serviceOverrides: { createArticle, autosave: false }
      },
      attachTo: document.body,
      global
    })

    try {
      await wrapper.get('[data-testid="editor-preview"]').trigger('click')
      await vi.dynamicImportSettled()
      await flushPromises()

      const dialog = document.querySelector('[data-testid="editor-preview-dialog"]')
      expect(dialog).not.toBeNull()
      expect(dialog?.querySelector('[data-testid="editor-preview-title"]')?.textContent?.trim()).toBe('未命名草稿')
      expect(dialog?.querySelector('[data-testid="editor-preview-body"]')?.textContent).toContain('暂未填写正文内容')
      expect(dialog?.querySelector('[data-testid="editor-preview-type-section"]')?.textContent).toContain('暂未添加曲目')
      expect(wrapper.find('[data-testid="editor-error"]').exists()).toBe(false)
      expect(createArticle).not.toHaveBeenCalled()
    } finally {
      wrapper.unmount()
    }
  })

  it('previews LITERATURE chapters with word counts, chapter switching, and unloaded chapter body notices', async () => {
    const createArticle = vi.fn(async () => ({ articleId: '101', version: 0, replayed: false }))
    const draft = createContentDraft('LITERATURE', { firstChapterTitle: '第一章 启程' })
    draft.title = '星海长歌'
    draft.bodyHtml = '<p>作品简介正文</p>'
    draft.literature.chapters[0]!.bodyHtml = '<p>第一段文字</p><script>alert(1)</script>'
    const unloadedChapter = {
      ...createLiteratureChapter('第二章 远航'),
      chapterId: 'ch-2',
      bodyHtml: null,
      savedBodyHtml: null,
      wordCount: 1234
    }
    draft.literature.chapters.push(unloadedChapter)

    const wrapper = mount(ContentEditorShell, {
      props: {
        initialDraft: draft,
        serviceOverrides: { createArticle, autosave: false }
      },
      attachTo: document.body,
      global
    })

    try {
      await wrapper.get('[data-testid="editor-preview"]').trigger('click')
      await vi.dynamicImportSettled()
      await flushPromises()

      const dialog = document.querySelector('[data-testid="editor-preview-dialog"]')
      expect(dialog).not.toBeNull()
      expect(dialog?.querySelector('[data-testid="editor-preview-literature-summary"]')?.textContent).toContain('共 2 章')
      expect(dialog?.querySelector('[data-testid="editor-preview-literature-summary"]')?.textContent).toContain('1247 字')

      // Chapter 1 is selected by default with sanitized reading body inside a semantic <ul>/<li> list
      const ch0Btn = dialog?.querySelector<HTMLButtonElement>('[data-testid="editor-preview-chapter-0"]')
      const ch1Btn = dialog?.querySelector<HTMLButtonElement>('[data-testid="editor-preview-chapter-1"]')
      const chapterList = ch0Btn?.closest('ul')
      expect(chapterList).not.toBeNull()
      expect(dialog?.querySelector('[role="list"]')).toBeNull()
      expect(ch0Btn?.parentElement?.tagName).toBe('LI')
      expect(ch1Btn?.parentElement?.tagName).toBe('LI')
      expect(Array.from(chapterList?.children ?? []).map(el => el.tagName)).toEqual(['LI', 'LI'])
      expect(ch0Btn?.getAttribute('aria-pressed')).toBe('true')
      expect(ch0Btn?.textContent).toContain('13 字')
      expect(ch1Btn?.textContent).toContain('1234 字')

      const chapterContent = dialog?.querySelector('[data-testid="editor-preview-chapter-content"]')
      expect(chapterContent?.textContent).toContain('第一段文字')
      expect(chapterContent?.querySelector('script')).toBeNull()
      expect(chapterContent?.querySelector('[data-testid="editor-preview-chapter-unloaded"]')).toBeNull()

      // Switch to Chapter 2 whose bodyHtml is null -> shows unloaded notice instead of empty body
      ch1Btn?.click()
      await flushPromises()

      expect(ch1Btn?.getAttribute('aria-pressed')).toBe('true')
      expect(dialog?.querySelector('[data-testid="editor-preview-chapter-unloaded"]')?.textContent).toContain('尚未载入')
      expect(createArticle).not.toHaveBeenCalled()
    } finally {
      wrapper.unmount()
    }
  })

  it('renders type-specific preview summaries for MUSIC, GALLERY, and GAME drafts', async () => {
    const musicDraft = createContentDraft('MUSIC')
    musicDraft.title = '夜色专辑'
    musicDraft.music.albumTitle = 'Midnight Echoes'
    musicDraft.music.albumArtist = 'Luna'
    musicDraft.music.releaseDate = '2026-05-01'
    musicDraft.music.tracks.push({ ...createMusicTrack(0), title: 'Opening Theme', artist: 'Luna' })

    const musicWrapper = mount(ContentEditorShell, {
      props: { initialDraft: musicDraft, serviceOverrides: { autosave: false } },
      attachTo: document.body,
      global
    })
    try {
      await musicWrapper.get('[data-testid="editor-preview"]').trigger('click')
      await vi.dynamicImportSettled()
      await flushPromises()
      const musicSection = document.querySelector('[data-testid="editor-preview-type-section"]')?.textContent ?? ''
      expect(musicSection).toContain('Midnight Echoes')
      expect(musicSection).toContain('Luna')
      expect(musicSection).toContain('Opening Theme')
    } finally {
      musicWrapper.unmount()
    }

    const galleryDraft = createContentDraft('GALLERY')
    galleryDraft.title = '概念画集'
    galleryDraft.gallery.layout = 'GRID'
    galleryDraft.gallery.images = [{ assetId: '301', title: '封面草图', caption: '初版线稿', altText: '' }]

    const galleryWrapper = mount(ContentEditorShell, {
      props: { initialDraft: galleryDraft, serviceOverrides: { autosave: false } },
      attachTo: document.body,
      global
    })
    try {
      await galleryWrapper.get('[data-testid="editor-preview"]').trigger('click')
      await vi.dynamicImportSettled()
      await flushPromises()
      const gallerySection = document.querySelector('[data-testid="editor-preview-type-section"]')?.textContent ?? ''
      expect(gallerySection).toContain('网格')
      expect(gallerySection).toContain('1 张图片')
      expect(gallerySection).toContain('封面草图')
      expect(gallerySection).toContain('初版线稿')
    } finally {
      galleryWrapper.unmount()
    }

    const gameDraft = createContentDraft('GAME')
    gameDraft.title = '星际旅人'
    gameDraft.game.developer = 'Starlight Studio'
    gameDraft.game.engine = 'Godot 4'
    gameDraft.game.media = [createGameShowcaseMedia('401', 'IMAGE', 'Screenshot 1')]
    const release = createGameRelease()
    release.versionName = '1.2.0'
    release.packages.push(createGamePackage('501'))
    release.links.push({ ...createGameDownloadLink(), label: 'Mirror', url: 'https://pan.baidu.com/s/test' })
    gameDraft.game.releases = [release]

    const gameWrapper = mount(ContentEditorShell, {
      props: { initialDraft: gameDraft, serviceOverrides: { autosave: false } },
      attachTo: document.body,
      global
    })
    try {
      await gameWrapper.get('[data-testid="editor-preview"]').trigger('click')
      await vi.dynamicImportSettled()
      await flushPromises()
      const gameSection = document.querySelector('[data-testid="editor-preview-type-section"]')?.textContent ?? ''
      expect(gameSection).toContain('Starlight Studio')
      expect(gameSection).toContain('Godot 4')
      expect(gameSection).toContain('1 项宣传素材')
      expect(gameSection).toContain('1.2.0')
      expect(gameSection).toContain('1 个文件 · 1 个链接')
    } finally {
      gameWrapper.unmount()
    }
  })

  it('disables the preview button only while formLocked is true and keeps it enabled while saving', async () => {
    let finishSubmit!: () => void
    const createArticle = vi.fn(() => new Promise<{ articleId: string, version: number, replayed: boolean }>((resolve) => {
      finishSubmit = () => resolve({ articleId: '102', version: 0, replayed: false })
    }))
    const draft = createContentDraft('VIDEO')
    draft.title = 'Submitting video'
    draft.video.episodes.push({ ...createVideoEpisode(), title: 'Ep 1', videoAssetId: '123456789012345678' })
    const saved = structuredClone(draft)
    saved.id = '102'

    const wrapper = mount(ContentEditorShell, {
      props: {
        initialDraft: draft,
        serviceOverrides: { createArticle, fetchArticle: vi.fn(async () => saved), autosave: false }
      },
      global
    })

    expect(wrapper.get('[data-testid="editor-preview"]').attributes('disabled')).toBeUndefined()
    await wrapper.get('[data-testid="editor-submit"]').trigger('click')
    await flushPromises()

    // While submitting, formLocked is true so preview is disabled
    expect(wrapper.get('[data-testid="editor-preview"]').attributes('disabled')).toBeDefined()

    finishSubmit()
    await flushPromises()

    expect(wrapper.get('[data-testid="editor-preview"]').attributes('disabled')).toBeUndefined()
  })

  it('does not mount ContentDraftPreviewDialog while previewOpen is false and mounts it only when opened', async () => {
    let previewMountCount = 0
    const wrapper = mount(ContentEditorShell, {
      props: {
        initialDraft: createContentDraft('VIDEO'),
        serviceOverrides: { autosave: false }
      },
      global: {
        stubs: {
          ...global.stubs,
          ContentDraftPreviewDialog: {
            props: ['open', 'draft'],
            emits: ['close'],
            mounted() {
              previewMountCount += 1
            },
            template: '<div data-testid="preview-dialog-stub" :data-open="String(open)"><button data-testid="preview-stub-close" @click="$emit(\'close\')">close</button></div>'
          }
        }
      }
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(previewMountCount).toBe(0)
    expect(wrapper.find('[data-testid="preview-dialog-stub"]').exists()).toBe(false)

    await wrapper.get('[data-testid="editor-preview"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(previewMountCount).toBe(1)
    expect(wrapper.get('[data-testid="preview-dialog-stub"]').attributes('data-open')).toBe('true')

    await wrapper.get('[data-testid="preview-stub-close"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="preview-dialog-stub"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
