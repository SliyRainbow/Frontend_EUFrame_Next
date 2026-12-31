import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import { useToast } from '../../app/composables/ui/useToast'
import type { MediaAssetSummary } from '../../app/features/media/model/asset'

const session = { sessionKey: ref('creator-1'), isAuthenticated: ref(true) }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))

function makeAsset(overrides: Partial<MediaAssetSummary> & { id: string }): MediaAssetSummary {
  return {
    originalFilename: `${overrides.id}.png`,
    kind: 'IMAGE',
    mimeType: 'image/png',
    byteSize: 2048,
    width: 640,
    height: 360,
    durationMs: null,
    status: 'READY',
    createdAt: '2026-11-06T00:00:00Z',
    previewable: true,
    inUse: false,
    ...overrides
  }
}

const stubs = {
  CreatorMobileTabs: { template: '<div />' },
  MediaAssetPreview: { props: ['asset'], template: '<div data-testid="preview-stub">{{ asset.originalFilename }}</div>' },
  UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
  ModalDialog: {
    props: ['open', 'title'],
    emits: ['close'],
    template: '<div v-if="open" v-bind="$attrs"><h2>{{ title }}</h2><slot /><slot name="actions" /></div>'
  }
}

describe('creator media library page', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useToast().toasts.value = []
    session.sessionKey.value = 'creator-1'
    session.isAuthenticated.value = true
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('supports debounced filename search, disables protected checkboxes, and runs bulk delete with summary toast', async () => {
    vi.useFakeTimers()
    const assets: MediaAssetSummary[] = [
      makeAsset({ id: '1', originalFilename: 'unused-cover.png', status: 'READY', inUse: false }),
      makeAsset({ id: '2', originalFilename: 'in-use-cover.png', status: 'READY', inUse: true }),
      makeAsset({ id: '3', originalFilename: 'processing-video.mp4', status: 'PROCESSING', inUse: false }),
      makeAsset({ id: '4', originalFilename: 'uploading-audio.mp3', status: 'UPLOADING', inUse: false }),
      makeAsset({ id: '5', originalFilename: 'unused-banner.png', status: 'READY', inUse: false })
    ]

    const fetchMock = vi.fn((url: string, options?: { method?: string, query?: Record<string, unknown>, body?: unknown }) => {
      if (url === '/api/v1/media' && (!options?.method || options.method === 'GET')) {
        const kw = String(options?.query?.keyword ?? '')
        const filtered = kw ? assets.filter(item => item.originalFilename.includes(kw)) : assets
        return Promise.resolve({ data: { items: filtered } })
      }
      if (url === '/api/v1/media/batch/delete' && options?.method === 'POST') {
        return Promise.resolve({
          data: {
            succeeded: ['1'],
            failed: [{ id: '5', status: 409, reason: 'Asset is now in use' }]
          }
        })
      }
      return Promise.resolve({ data: {} })
    })
    ;(globalThis as Record<string, unknown>).$fetch = fetchMock

    const { default: CreatorMediaPage } = await import('../../app/pages/creator/media.vue')
    const wrapper = mount(CreatorMediaPage, { global: { stubs } })
    await flushPromises()

    // Protected assets must have disabled checkboxes; unused READY assets must be enabled
    expect(wrapper.get('[data-testid="media-select-1"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="media-select-2"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="media-select-3"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="media-select-4"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="media-select-5"]').attributes('disabled')).toBeUndefined()

    // Select all unused selects only assets 1 and 5
    await wrapper.get('[data-testid="media-select-all-unused"]').trigger('click')
    expect(wrapper.find('[data-testid="media-bulk-bar"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="media-selected-count"]').text()).toContain('2')

    // Open confirmation modal and confirm bulk delete
    await wrapper.get('[data-testid="media-bulk-delete"]').trigger('click')
    expect(wrapper.find('[data-testid="media-bulk-delete-dialog"]').exists()).toBe(true)
    await wrapper.get('[data-testid="media-bulk-delete-confirm"]').trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/media/batch/delete', expect.objectContaining({
      method: 'POST',
      body: { assetIds: ['1', '5'] }
    }))

    // Succeeded item removed, failed item remains, selection cleared, warning toast shown
    expect(wrapper.find('[data-testid="media-bulk-bar"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="media-select-1"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="media-select-5"]').exists()).toBe(true)
    const toasts = useToast().toasts.value
    expect(toasts).toHaveLength(1)
    expect(toasts[0]?.color).toBe('warning')
    expect(toasts[0]?.description).toContain('Asset is now in use')

    // Debounced keyword search triggers GET /api/v1/media?keyword=...
    const searchField = wrapper.get('[data-testid="media-search-input"]')
    ;(searchField.element as unknown as { value: string }).value = 'cover'
    await searchField.trigger('input')
    await vi.advanceTimersByTimeAsync(350)
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/media', expect.objectContaining({
      query: expect.objectContaining({ keyword: 'cover' })
    }))

    wrapper.unmount()
  })
})
