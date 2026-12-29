import { flushPromises, mount } from '@vue/test-utils'
import { createContentDraft, createVideoEpisode } from '../../../app/features/content/model/draft'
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
    const createArticle = vi.fn(() => new Promise<{ articleId: string; version: number; replayed: boolean }>((resolve) => {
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
})
