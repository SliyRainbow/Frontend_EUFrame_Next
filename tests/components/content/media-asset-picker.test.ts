import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MediaAssetField from '../../../app/components/content/editor/MediaAssetField.vue'
import MediaAssetLibraryDialog from '../../../app/components/content/editor/MediaAssetLibraryDialog.vue'
import MediaAssetPreview from '../../../app/components/content/editor/MediaAssetPreview.vue'
import type { MediaAssetSummary } from '../../../app/features/content/model/media-asset'

const {
  lookupMediaAssets,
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

vi.mock('../../../app/features/content/api/content-media-assets', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../app/features/content/api/content-media-assets')>()
  return { ...original, lookupMediaAssets }
})

vi.mock('../../../app/composables/content/useMediaUpload', async () => {
  const { ref } = await import('vue')
  return {
    useMediaUpload: () => ({
      tasks: uploadTasks, pending: ref([]), createTask, recover: vi.fn()
    })
  }
})

vi.mock('../../../app/composables/content/useMediaAssetCatalog', async () => {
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

vi.mock('../../../app/composables/content/useMediaAssetAccess', async () => {
  const { ref } = await import('vue')
  return {
    useMediaAssetAccess: () => ({
      url: ref<string | null>(null), expiresAt: ref<string | null>(null), pending: ref(false), error: ref(null),
      resolve: vi.fn(), peek: vi.fn(() => null), clear: vi.fn()
    })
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
    catalogItems.value = [asset()]
    const wrapper = mount(MediaAssetLibraryDialog, {
      attachTo: document.body,
      props: { open: true, kind: 'IMAGE' },
      global: {
        stubs: {
          ...stubs,
          MediaAssetPreview: {
            props: ['asset', 'defer'],
            template: '<span data-testid="preview-defer">{{ String(defer) }}</span>'
          }
        }
      }
    })
    expect(document.body.querySelector<HTMLElement>('[data-testid="preview-defer"]')).not.toBeNull()
    wrapper.unmount()
  })
})

describe('MediaAssetPreview', () => {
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
})
