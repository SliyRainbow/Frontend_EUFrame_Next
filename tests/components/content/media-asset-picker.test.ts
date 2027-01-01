import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MediaAssetField from '../../../app/components/content/editor/MediaAssetField.vue'
import MediaAssetLibraryDialog from '../../../app/components/content/editor/MediaAssetLibraryDialog.vue'
import MediaAssetPreview from '../../../app/components/content/editor/MediaAssetPreview.vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'
import type { MediaAssetSummary } from '../../../app/features/media/model/asset'
import { defaultPublicSettings, normalizePublicSettings, useSiteSettings } from '../../../app/composables/system/useSiteSettings'

const {
  lookupMediaAssets,
  resolveMediaAccess,
  startUpload,
  createTask,
  uploadTasks,
  catalogItems,
  catalogPending,
  catalogError,
  catalogInitialized,
  catalogNextCursor,
  catalogLoadMore,
  catalogReload,
  catalogReset
} = vi.hoisted(() => {
  const catalogNextCursor = { value: undefined as string | undefined }
  return {
    lookupMediaAssets: vi.fn(),
    resolveMediaAccess: vi.fn(),
    startUpload: vi.fn(),
    createTask: vi.fn(),
    uploadTasks: { value: [] },
    catalogItems: { value: [] },
    catalogPending: { value: false },
    catalogError: { value: null },
    catalogInitialized: { value: true },
    catalogNextCursor,
    catalogLoadMore: vi.fn(),
    catalogReload: vi.fn(),
    catalogReset: vi.fn()
  }
})

vi.mock('../../../app/features/media/api/assets', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../app/features/media/api/assets')>()
  return { ...original, lookupMediaAssets }
})

vi.mock('../../../app/composables/media/useMediaUpload', async () => {
  const { ref } = await import('vue')
  return {
    useMediaUpload: () => ({
      tasks: uploadTasks, pending: ref([]), createTask, recover: vi.fn()
    })
  }
})

vi.mock('../../../app/composables/media/useMediaAssetCatalog', async () => {
  const { computed } = await import('vue')
  return {
    useMediaAssetCatalog: () => ({
      items: catalogItems,
      nextCursor: catalogNextCursor,
      pending: catalogPending,
      error: catalogError,
      initialized: catalogInitialized,
      hasMore: computed(() => Boolean(catalogNextCursor.value)),
      loadMore: catalogLoadMore,
      reload: catalogReload,
      reset: catalogReset
    })
  }
})

vi.mock('../../../app/composables/media/useMediaAssetAccess', async () => {
  const { ref } = await import('vue')
  return {
    useMediaAssetAccess: () => {
      const url = ref<string | null>(null)
      const pending = ref(false)
      return {
        url, expiresAt: ref<string | null>(null), pending, error: ref(null),
        resolve: async (assetId: string) => {
          pending.value = true
          try { url.value = await resolveMediaAccess(assetId); return url.value } finally { pending.value = false }
        },
        peek: vi.fn(() => null), clear: () => { url.value = null }
      }
    }
  }
})

const stubs = {
  UIcon: { props: ['name'], template: '<span :data-icon="name" />' }
}

function asset(overrides: Partial<MediaAssetSummary> = {}): MediaAssetSummary {
  return {
    id: 'asset-1',
    originalFilename: 'cover.png',
    kind: 'IMAGE',
    mimeType: 'image/png',
    byteSize: 2048,
    width: 1200,
    height: 800,
    durationMs: null,
    status: 'READY',
    createdAt: '2026-08-06T10:00:00Z',
    previewable: true,
    ...overrides
  }
}

function mountField(props: Record<string, unknown> = {}) {
  return mount(MediaAssetField, {
    props: { modelValue: '', label: '封面', kind: 'image', ...props },
    global: {
      stubs: {
        ...stubs,
        MediaAssetPreview: {
          props: ['asset'],
          template: '<div data-testid="preview-stub">{{ asset.originalFilename }}</div>'
        },
        MediaAssetLibraryDialog: {
          props: ['open', 'kind', 'selected'],
          emits: ['update:open', 'select'],
          template: '<button v-if="open" data-testid="dialog-select" @click="$emit(\'select\', { id: \'asset-2\', originalFilename: \'library.mp4\', kind, mimeType: \'video/mp4\', byteSize: 3, width: 10, height: 10, durationMs: 1000, status: \'READY\', createdAt: \'now\', previewable: true })">select</button>'
        }
      }
    }
  })
}

beforeEach(() => {
  lookupMediaAssets.mockReset()
  lookupMediaAssets.mockResolvedValue([])
  resolveMediaAccess.mockReset()
  resolveMediaAccess.mockResolvedValue('/api/v1/media/1/content')
  startUpload.mockReset()
  createTask.mockReset()
  uploadTasks.value = []
  catalogItems.value = []
  catalogPending.value = false
  catalogError.value = null
  catalogInitialized.value = true
  catalogNextCursor.value = undefined
  catalogLoadMore.mockReset()
  catalogReload.mockReset()
  catalogReset.mockReset()
})

afterEach(() => {
  document.body.innerHTML = ''
})

describe('MediaAssetField', () => {
  it.each(['close', 'replace', 'session'] as const)('opens media only on request and removes the player on %s', async (action) => {
    lookupMediaAssets.mockImplementation(async ([id]: string[]) => [asset({ id, kind: 'VIDEO', mimeType: 'video/mp4' })])
    const wrapper = mount(MediaAssetField, {
      attachTo: document.body,
      props: { modelValue: '1', label: 'Video', kind: 'video', layout: 'row' },
      global: { stubs: { ...stubs, MediaAssetLibraryDialog: true } }
    })
    await flushPromises()
    expect(resolveMediaAccess).not.toHaveBeenCalled()
    expect(document.body.querySelector('video')).toBeNull()
    await wrapper.get('[data-testid="media-asset-open-preview"]').trigger('click')
    await flushPromises()
    expect(resolveMediaAccess).toHaveBeenCalledTimes(1)
    expect(document.body.querySelector('[data-testid="media-asset-preview-dialog"] video')).not.toBeNull()

    if (action === 'close') document.body.querySelector('[data-testid="media-asset-preview-dialog"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    if (action === 'replace') await wrapper.setProps({ modelValue: '2' })
    if (action === 'session') useAuthSession().invalidateSession()
    await flushPromises()
    expect(document.body.querySelector('video')).toBeNull()
    wrapper.unmount()
  })

  it('does not restore asset metadata from a previous session', async () => {
    let finish!: (value: MediaAssetSummary[]) => void
    lookupMediaAssets.mockReturnValue(new Promise((resolve) => { finish = resolve }))
    const wrapper = mountField({ modelValue: '1' })
    useAuthSession().invalidateSession()
    finish([asset({ id: '1', originalFilename: 'private.png' })])
    await flushPromises()
    expect(wrapper.find('[data-testid="preview-stub"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="media-asset-restoring"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it.each(['session', 'kind', 'unmount'] as const)('does not select a completed upload after %s changes', async (change) => {
    let finish!: () => void
    const file = new File(['video'], 'private.mp4', { type: 'video/mp4' })
    const task = { id: 'delayed', file, start: vi.fn(() => new Promise<void>((resolve) => { finish = resolve })),
      completion: { assetId: 'private' } }
    createTask.mockImplementation(() => {
      uploadTasks.value = [{ id: task.id, task, fileName: file.name, byteSize: file.size }]
      return task
    })
    const wrapper = mountField({ kind: 'video' })
    const input = wrapper.get('input[type="file"]')
    Object.defineProperty(input.element, 'files', { configurable: true, value: [file] })
    await input.trigger('change')
    if (change === 'session') useAuthSession().invalidateSession()
    if (change === 'kind') await wrapper.setProps({ kind: 'image' })
    if (change === 'unmount') wrapper.unmount()
    finish()
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(wrapper.emitted('asset-picked')).toBeUndefined()
    wrapper.unmount()
  })

  it('shows upload and library actions without exposing an ID input', () => {
    const wrapper = mountField()
    expect(wrapper.get('[data-testid="media-asset-upload"]').text()).toContain('上传')
    expect(wrapper.get('[data-testid="media-asset-library"]').text()).toContain('从资源库选择')
    expect(wrapper.find('input:not([type="file"])').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('资产 ID')
  })

  it('restores an existing draft selection with lookup', async () => {
    lookupMediaAssets.mockResolvedValue([asset({ id: '9223372036854775807' })])
    const wrapper = mountField({ modelValue: '9223372036854775807' })
    await flushPromises()

    expect(lookupMediaAssets).toHaveBeenCalledWith(['9223372036854775807'], expect.anything())
    expect(wrapper.get('[data-testid="preview-stub"]').text()).toBe('cover.png')
  })

  it('optimistically displays a successful upload and then looks it up', async () => {
    let finish!: () => void
    startUpload.mockImplementation(async () => { finish() })
    const file = new File(['video'], 'new.mp4', { type: 'video/mp4' })
    const task = {
      id: 'task-1', file, status: 'idle', progress: 0, speed: 0, uploadedBytes: 0,
      session: null as { assetId?: string } | null,
      completion: { assetId: 'asset-uploaded' }, error: null,
      start: startUpload, pause: vi.fn(), resume: vi.fn(), cancel: vi.fn()
    }
    createTask.mockImplementation(() => {
      uploadTasks.value = [{ task, id: task.id, fileName: file.name, byteSize: file.size, status: 'completed', progress: 1, speed: 0, uploadedBytes: file.size, sessionId: null, assetId: 'asset-uploaded', error: null }]
      finish = () => undefined
      return task
    })
    lookupMediaAssets.mockResolvedValue([asset({ id: 'asset-uploaded', originalFilename: 'new.mp4', kind: 'VIDEO', mimeType: 'video/mp4' })])

    const wrapper = mountField({ kind: 'video' })
    const input = wrapper.get('input[type="file"]')
    Object.defineProperty(input.element, 'files', { configurable: true, value: [file] })
    await input.trigger('change')
    await flushPromises()

    expect(createTask).toHaveBeenCalledWith(file, 'VIDEO')
    expect(wrapper.emitted('update:modelValue')).toContainEqual(['asset-uploaded'])
    expect(lookupMediaAssets).toHaveBeenCalledWith(['asset-uploaded'], expect.anything())
  })

  it('selects from the library, replaces it, and removes with an empty ID', async () => {
    const wrapper = mountField()
    await wrapper.get('[data-testid="media-asset-library"]').trigger('click')
    await wrapper.get('[data-testid="dialog-select"]').trigger('click')

    expect(wrapper.emitted('update:modelValue')).toContainEqual(['asset-2'])
    expect(wrapper.get('[data-testid="preview-stub"]').text()).toBe('library.mp4')
    expect(wrapper.find('[data-testid="media-asset-replace-library"]').exists()).toBe(true)

    await wrapper.get('[data-testid="media-asset-remove"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toContainEqual([''])
  })

  it('tells the parent which file was picked so it can prefill details', async () => {
    const wrapper = mountField()
    await wrapper.get('[data-testid="media-asset-library"]').trigger('click')
    await wrapper.get('[data-testid="dialog-select"]').trigger('click')

    expect(wrapper.emitted('asset-picked')).toEqual([[{ id: 'asset-2', originalFilename: 'library.mp4' }]])
  })

  it('lazily mounts MediaAssetLibraryDialog only when opened and restores body overflow on close and unmount', async () => {
    catalogItems.value = [asset({ id: 'asset-lazy', originalFilename: 'lazy.png' })]
    const wrapper = mount(MediaAssetField, {
      attachTo: document.body,
      props: { modelValue: '', label: '封面', kind: 'image' },
      global: { stubs }
    })
    await flushPromises()

    expect(document.body.querySelector('[data-testid="media-asset-library-dialog"]')).toBeNull()
    expect(catalogReload).not.toHaveBeenCalled()
    expect(document.body.style.overflow).toBe('')

    await wrapper.get('[data-testid="media-asset-library"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(document.body.querySelector('[data-testid="media-asset-library-dialog"]')).not.toBeNull()
    expect(catalogReload).toHaveBeenCalledTimes(1)
    expect(document.body.style.overflow).toBe('hidden')

    // Closing via Escape unmounts the dialog and clears body overflow
    document.body.querySelector('[data-testid="media-asset-library-dialog"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flushPromises()

    expect(document.body.querySelector('[data-testid="media-asset-library-dialog"]')).toBeNull()
    expect(document.body.style.overflow).toBe('')

    // Reopening and unmounting parent while open also cleans up body overflow
    await wrapper.get('[data-testid="media-asset-library"]').trigger('click')
    await flushPromises()
    expect(document.body.style.overflow).toBe('hidden')

    wrapper.unmount()
    expect(document.body.style.overflow).toBe('')
  })
})

describe('MediaAssetField and the upload settings', () => {
  afterEach(() => {
    useSiteSettings().settings.value = defaultPublicSettings()
  })

  async function choose(wrapper: ReturnType<typeof mountField>, file: File) {
    const input = wrapper.get('input[type="file"]')
    Object.defineProperty(input.element, 'files', { configurable: true, value: [file] })
    await input.trigger('change')
    await flushPromises()
  }

  it('offers only the configured extensions and states the rules', () => {
    const wrapper = mountField({ kind: 'archive' })

    expect(wrapper.get('input[type="file"]').attributes('accept')).toBe('.zip,.7z,.rar,.apk')
    expect(wrapper.get('[data-testid="media-asset-rules"]').text()).toBe('支持 zip、7z、rar和apk，单个不超过 2 GB')
  })

  it('uploads a 7z as it is even when the browser reports a vague type (the server types it by extension)', async () => {
    createTask.mockImplementation((file: File) => ({ id: 'task-7z', file, start: vi.fn(async () => undefined) }))
    const wrapper = mountField({ kind: 'archive' })
    const file = new File(['7z'], 'Game-Win64.7z', { type: 'application/x-compressed' })

    await choose(wrapper, file)

    expect(createTask).toHaveBeenCalledWith(file, 'ARCHIVE')
  })

  it('refuses files outside the rules and says why instead of uploading them', async () => {
    useSiteSettings().settings.value = normalizePublicSettings({ upload: { archive: { extensions: ['zip'], maxBytes: 1024 * 1024 } } })
    const wrapper = mountField({ kind: 'archive' })

    await choose(wrapper, new File(['MZ'], 'setup.exe', { type: 'application/x-msdownload' }))
    expect(wrapper.get('[data-testid="media-asset-rejection"]').text()).toBe('「setup.exe」的格式不支持，这里可以上传 zip')

    await choose(wrapper, new File([new Uint8Array(1024 * 1024 + 1)], 'huge.zip', { type: 'application/zip' }))
    expect(wrapper.get('[data-testid="media-asset-rejection"]').text()).toBe('「huge.zip」超过了 1 MB 的上限')
    expect(createTask).not.toHaveBeenCalled()
  })

  it('keeps the library but disables uploading when the site closed the category', () => {
    useSiteSettings().settings.value = normalizePublicSettings({ upload: { video: { extensions: [], maxBytes: 1024 * 1024 } } })
    const wrapper = mountField({ kind: 'video' })

    expect(wrapper.get('[data-testid="media-asset-upload"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="media-asset-library"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="media-asset-rules"]').text()).toBe('站点暂未开放这类文件的上传')
  })
})

describe('MediaAssetLibraryDialog', () => {
  it('loads READY assets for the field kind, paginates, and confirms selection', async () => {
    catalogItems.value = [asset(), asset({ id: 'asset-2', originalFilename: 'second.png' })]
    catalogNextCursor.value = 'next'
    const wrapper = mount(MediaAssetLibraryDialog, {
      attachTo: document.body,
      props: { open: true, kind: 'IMAGE' },
      global: { stubs: { ...stubs, MediaAssetPreview: true } }
    })
    await flushPromises()

    expect(catalogReload).toHaveBeenCalled()
    const item = document.body.querySelector<HTMLElement>('[data-testid="media-library-item-asset-2"]')
    const confirm = document.body.querySelector<HTMLElement>('[data-testid="media-library-confirm"]')
    expect(item).not.toBeNull()
    expect(confirm).not.toBeNull()
    item?.click()
    await flushPromises()
    confirm?.click()
    await flushPromises()
    expect(wrapper.emitted('select')).toEqual([[expect.objectContaining({ id: 'asset-2', kind: 'IMAGE' })]])

    await wrapper.setProps({ open: true })
    await flushPromises()
    document.body.querySelector<HTMLElement>('[data-testid="media-library-load-more"]')?.click()
    expect(catalogLoadMore).toHaveBeenCalled()
  })

  it('passes deferred preview cards so signed URLs are requested only on demand', () => {
    catalogItems.value = [asset({ id: 'video-1', kind: 'VIDEO', mimeType: 'video/mp4' })]
    const wrapper = mount(MediaAssetLibraryDialog, {
      attachTo: document.body,
      props: { open: true, kind: 'VIDEO' },
      global: {
        stubs: {
          ...stubs,
          MediaAssetPreview: {
            props: { asset: Object, defer: Boolean },
            template: '<span data-testid="preview-defer">{{ String(defer) }}</span>'
          }
        }
      }
    })
    expect(document.body.querySelector<HTMLElement>('[data-testid="preview-defer"]')?.textContent).toBe('true')
    wrapper.unmount()
  })

  it('shows images as lazily loaded thumbnails from the site media endpoint', () => {
    catalogItems.value = [asset()]
    const wrapper = mount(MediaAssetLibraryDialog, {
      attachTo: document.body,
      props: { open: true, kind: 'IMAGE' },
      global: { stubs }
    })

    const image = document.body.querySelector<HTMLImageElement>('[data-testid="media-library-item-asset-1"] img')
    expect(image?.getAttribute('src')).toBe('/api/v1/media/asset-1/content')
    expect(image?.getAttribute('loading')).toBe('lazy')
    expect(document.body.querySelector('[data-testid="media-library-item-asset-1"]')?.textContent).toContain('1200 × 800')
    wrapper.unmount()
  })

  it('keeps mixed file rows lightweight and switches to preview cards when filtered by video', async () => {
    const video = { ...asset({ kind: 'VIDEO', mimeType: 'video/mp4', originalFilename: 'episode.mp4' }), usedInArticle: true }
    catalogItems.value = [video]
    const wrapper = mount(MediaAssetLibraryDialog, {
      attachTo: document.body,
      props: { open: true, kinds: ['VIDEO', 'SUBTITLE'], multiple: true },
      global: { stubs }
    })
    await flushPromises()
    const option = () => document.body.querySelector<HTMLElement>('[role="option"]')!
    expect(option().textContent).toContain('本稿已引用')
    expect(option().querySelector('.media-preview-surface')).toBeNull()
    expect(resolveMediaAccess).not.toHaveBeenCalled()
    option().click()
    document.body.querySelector<HTMLElement>('[data-testid="media-library-kind-VIDEO"]')!.click()
    await flushPromises()
    expect(option().getAttribute('aria-selected')).toBe('true')
    expect(option().querySelector('.media-preview-surface')).not.toBeNull()
    expect(option().querySelector('.library-option__check')?.textContent).toBe('1')
    expect(option().textContent).toContain('episode.mp4')
    wrapper.unmount()
  })

  it('confirms a single pick on double click', async () => {
    catalogItems.value = [asset(), asset({ id: 'asset-2' })]
    const wrapper = mount(MediaAssetLibraryDialog, {
      attachTo: document.body,
      props: { open: true, kind: 'IMAGE' },
      global: { stubs }
    })

    document.body.querySelector('[data-testid="media-library-item-asset-2"]')?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    await flushPromises()
    expect(wrapper.emitted('select')).toEqual([[expect.objectContaining({ id: 'asset-2' })]])
    expect(wrapper.emitted('update:open')).toEqual([[false]])
    wrapper.unmount()
  })
})

describe('MediaAssetLibraryDialog multiple selection', () => {
  function mountMultiple(props: Record<string, unknown> = {}) {
    catalogItems.value = ['a', 'b', 'c', 'd'].map(id => asset({ id, originalFilename: `${id}.png` }))
    return mount(MediaAssetLibraryDialog, {
      attachTo: document.body,
      props: { open: true, kind: 'IMAGE', multiple: true, purpose: 'insert', ...props },
      global: { stubs }
    })
  }

  function option(id: string): HTMLElement {
    return document.body.querySelector<HTMLElement>(`[data-testid="media-library-item-${id}"]`)!
  }

  function text(testId: string): string {
    return document.body.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim() ?? ''
  }

  it('queues picks in click order, numbers them and hands them over in that order', async () => {
    const wrapper = mountMultiple()
    expect(document.body.querySelector('[role="listbox"]')?.getAttribute('aria-multiselectable')).toBe('true')
    expect(text('media-library-confirm')).toBe('插入')

    option('c').click()
    option('a').click()
    option('d').click()
    await flushPromises()
    expect(option('c').getAttribute('aria-selected')).toBe('true')
    expect(option('c').textContent).toContain('1')
    expect(option('a').textContent).toContain('2')
    expect(text('media-library-picked')).toBe('已选 3 项')
    expect(text('media-library-confirm')).toBe('插入（3）')

    // 取消中间一张，后面的顺延
    option('a').click()
    await flushPromises()
    expect(option('a').getAttribute('aria-selected')).toBe('false')
    expect(option('d').textContent).toContain('2')

    document.body.querySelector<HTMLElement>('[data-testid="media-library-confirm"]')!.click()
    await flushPromises()
    expect(wrapper.emitted('select-many')?.[0]?.[0]).toEqual([
      expect.objectContaining({ id: 'c' }),
      expect.objectContaining({ id: 'd' })
    ])
    expect(wrapper.emitted('select')).toBeUndefined()
    wrapper.unmount()
  })

  it('stops at the limit, says so, and lets a pick be swapped after deselecting one', async () => {
    const wrapper = mountMultiple({ purpose: 'add', max: 2 })

    option('a').click()
    option('b').click()
    option('c').click()
    await flushPromises()
    expect(option('c').getAttribute('aria-selected')).toBe('false')
    expect(option('c').getAttribute('aria-disabled')).toBe('true')
    expect(text('media-library-picked')).toBe('已选 2 / 2 项')
    expect(text('media-library-full')).toContain('已选满')
    expect(text('media-library-confirm')).toBe('添加（2）')

    option('a').click()
    option('c').click()
    await flushPromises()
    expect(option('c').getAttribute('aria-selected')).toBe('true')
    expect(document.body.querySelector('[data-testid="media-library-full"]')).not.toBeNull()
    wrapper.unmount()
  })

  it('marks assets already in use and never selects them', async () => {
    const wrapper = mountMultiple({ purpose: 'add', usedIds: ['b'] })

    expect(option('b').textContent).toContain('已添加')
    expect(option('b').getAttribute('aria-disabled')).toBe('true')
    option('b').click()
    await flushPromises()
    expect(option('b').getAttribute('aria-selected')).toBe('false')
    expect(document.body.querySelector<HTMLButtonElement>('[data-testid="media-library-confirm"]')?.disabled).toBe(true)
    wrapper.unmount()
  })

  it('clears the queue and starts empty every time it opens', async () => {
    const wrapper = mountMultiple()

    option('a').click()
    await flushPromises()
    document.body.querySelector<HTMLElement>('[data-testid="media-library-clear"]')!.click()
    await flushPromises()
    expect(text('media-library-picked')).toBe('已选 0 项')

    option('b').click()
    await wrapper.setProps({ open: false })
    await wrapper.setProps({ open: true })
    await flushPromises()
    expect(option('b').getAttribute('aria-selected')).toBe('false')
    wrapper.unmount()
  })

  it('returns focus to the control that opened it', async () => {
    const opener = document.createElement('button')
    document.body.append(opener)
    opener.focus()
    const wrapper = mountMultiple({ open: false })
    await wrapper.setProps({ open: true })
    await flushPromises()
    expect(document.activeElement?.getAttribute('role')).toBe('dialog')

    await wrapper.setProps({ open: false })
    expect(document.activeElement).toBe(opener)
    wrapper.unmount()
    opener.remove()
  })
})

describe('MediaAssetPreview', () => {
  it('shows the audio icon without requesting playback until the preview is interactive', async () => {
    const audio = asset({ kind: 'AUDIO', mimeType: 'audio/mpeg', originalFilename: 'track.mp3' })
    const wrapper = mount(MediaAssetPreview, { props: { asset: audio, interactive: false }, global: { stubs } })
    await flushPromises()
    expect(wrapper.find('[data-icon=i-lucide-music-2]').exists()).toBe(true)
    expect(wrapper.find('audio').exists()).toBe(false)
    expect(resolveMediaAccess).not.toHaveBeenCalled()
    await wrapper.setProps({ interactive: true })
    await flushPromises()
    expect(wrapper.get('audio').element.controls).toBe(true)
    expect(resolveMediaAccess).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('keeps a video placeholder until the first frame and resets it for a new library asset', async () => {
    const video = asset({ kind: 'VIDEO', mimeType: 'video/mp4', originalFilename: 'episode.mp4' })
    const wrapper = mount(MediaAssetPreview, { props: { asset: video, interactive: false }, global: { stubs } })
    const icon = '[data-icon="i-lucide-film"]'
    await flushPromises()
    expect(wrapper.find(icon).exists()).toBe(true)
    await wrapper.get('video').trigger('loadeddata')
    expect(wrapper.find(icon).exists()).toBe(false)
    await wrapper.setProps({ asset: { ...video, id: 'asset-2' } })
    await flushPromises()
    expect(wrapper.find(icon).exists()).toBe(true)
    wrapper.unmount()
  })

  it.each(['VIDEO', 'AUDIO'] as const)('shows %s metadata without fetching media or mounting a player in a file row', async (kind) => {
    const wrapper = mount(MediaAssetPreview, {
      props: { layout: 'row', asset: asset({ kind, mimeType: kind === 'VIDEO' ? 'video/mp4' : 'audio/mpeg', byteSize: 0 }) },
      global: { stubs }
    })
    await flushPromises()
    expect(resolveMediaAccess).not.toHaveBeenCalled()
    expect(wrapper.find('video, audio').exists()).toBe(false)
    expect(wrapper.text()).toContain('cover.png')
    expect(wrapper.text()).not.toContain('0 B')
    wrapper.unmount()
  })

  it('renders file metadata even when no preview URL is fetched', () => {
    const wrapper = mount(MediaAssetPreview, {
      props: { asset: asset({ previewable: false, durationMs: 61_000 }) },
      global: { stubs }
    })
    expect(wrapper.text()).toContain('cover.png')
    expect(wrapper.text()).toContain('image/png')
    expect(wrapper.text()).toContain('1:01')
    expect(wrapper.text()).toContain('1200 x 800')
  })

  it('shows files without a picture as one compact row instead of an empty preview frame', () => {
    const wrapper = mount(MediaAssetPreview, {
      props: { asset: asset({ kind: 'ARCHIVE', originalFilename: 'Game-Win64.zip', mimeType: 'application/zip', byteSize: 3 * 1024 * 1024, width: null, height: null, previewable: false }) },
      global: { stubs }
    })

    expect(wrapper.find('.aspect-video').exists()).toBe(false)
    expect(wrapper.find('[data-icon="i-lucide-file-archive"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Game-Win64.zip')
    expect(wrapper.text()).toContain('压缩包 · 3.00 MB')
  })
})
