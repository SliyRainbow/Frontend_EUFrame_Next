import { defineComponent, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import {
  swapAdjacentItem,
  useModeratorMediaEditor,
  type UseModeratorMediaEditorOptions
} from '../../app/composables/admin/useModeratorMediaEditor'
import { DOWNLOAD_POLICIES, type DownloadPolicy } from '../../app/features/content/model/downloadSettings'

function setupEditor(options: UseModeratorMediaEditorOptions) {
  let api!: ReturnType<typeof useModeratorMediaEditor>
  const wrapper = mount(defineComponent({
    setup() {
      api = useModeratorMediaEditor(options)
      return () => null
    }
  }))
  return { api, wrapper }
}

function changeEvent(value: string): Event {
  return { target: { value } } as unknown as Event
}

describe('useModeratorMediaEditor', () => {
  it('exposes translated policyOptions and resolves policyOf defaults reactively', () => {
    const policies = ref<Record<string, DownloadPolicy>>({ '101': 'SIGNIN' })
    const onPolicyChange = vi.fn<(assetId: string, policy: DownloadPolicy) => void>()
    const { api, wrapper } = setupEditor({
      policies,
      assetNames: () => ({}),
      onPolicyChange
    })

    expect(api.policyOptions.value.map(option => option.value)).toEqual([...DOWNLOAD_POLICIES])
    expect(api.policyOptions.value.every(option => option.label.length > 0)).toBe(true)
    expect(api.policyOf('101')).toBe('SIGNIN')
    expect(api.policyOf('999')).toBe('ALLOW')
    expect(api.policyOf('')).toBe('ALLOW')

    policies.value = { '101': 'PASS' }
    expect(api.policyOf('101')).toBe('PASS')
    wrapper.unmount()
  })

  it('emits onPolicyChange only for non-empty assetId and valid DownloadPolicy values', () => {
    const onPolicyChange = vi.fn<(assetId: string, policy: DownloadPolicy) => void>()
    const { api, wrapper } = setupEditor({
      policies: () => ({}),
      assetNames: () => ({}),
      onPolicyChange
    })

    api.setPolicy('301', changeEvent('REPLY'))
    expect(onPolicyChange).toHaveBeenCalledTimes(1)
    expect(onPolicyChange).toHaveBeenCalledWith('301', 'REPLY')

    api.setPolicy('', changeEvent('SIGNIN'))
    api.setPolicy('301', changeEvent('INVALID_POLICY'))
    api.setPolicy('301', changeEvent(''))
    expect(onPolicyChange).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('resolves assetLabel from assetNames with id and empty fallbacks', () => {
    const assetNames = ref<Record<string, string>>({ '401': 'episode-01.mp4' })
    const { api, wrapper } = setupEditor({
      policies: () => ({}),
      assetNames,
      onPolicyChange: () => undefined
    })

    expect(api.assetLabel('401')).toBe('episode-01.mp4')
    expect(api.assetLabel('402')).toBe('#402')
    expect(api.assetLabel('')).toBe('—')

    assetNames.value = { '402': 'cover.png' }
    expect(api.assetLabel('402')).toBe('cover.png')
    wrapper.unmount()
  })

  it('resolves thumbUrl using previewUrls, API fallback, and brokenThumbs state', () => {
    const previewUrls = ref<Record<string, string>>({ '501': 'blob:preview-501' })
    const { api, wrapper } = setupEditor({
      policies: () => ({}),
      assetNames: () => ({}),
      previewUrls,
      onPolicyChange: () => undefined
    })

    expect(api.thumbUrl('')).toBe('')
    expect(api.thumbUrl('501')).toBe('blob:preview-501')
    expect(api.thumbUrl('502/a b')).toBe('/api/v1/media/502%2Fa%20b/content')

    api.brokenThumbs.value['501'] = true
    expect(api.thumbUrl('501')).toBe('')
    wrapper.unmount()
  })

  it('falls back to media content URL when previewUrls is omitted', () => {
    const { api, wrapper } = setupEditor({
      policies: () => ({}),
      assetNames: () => ({}),
      onPolicyChange: () => undefined
    })

    expect(api.thumbUrl('601')).toBe('/api/v1/media/601/content')
    api.brokenThumbs.value['601'] = true
    expect(api.thumbUrl('601')).toBe('')
    wrapper.unmount()
  })
})

describe('swapAdjacentItem', () => {
  it('swaps adjacent items upward and downward without mutating the source array', () => {
    const source = ['a', 'b', 'c']

    expect(swapAdjacentItem(source, 1, -1)).toEqual(['b', 'a', 'c'])
    expect(swapAdjacentItem(source, 1, 1)).toEqual(['a', 'c', 'b'])
    expect(source).toEqual(['a', 'b', 'c'])
  })

  it('returns null for out-of-bounds indices and empty arrays', () => {
    expect(swapAdjacentItem(['a', 'b'], 0, -1)).toBeNull()
    expect(swapAdjacentItem(['a', 'b'], 1, 1)).toBeNull()
    expect(swapAdjacentItem(['a'], 0, -1)).toBeNull()
    expect(swapAdjacentItem(['a'], 0, 1)).toBeNull()
    expect(swapAdjacentItem([], 0, 1)).toBeNull()
    expect(swapAdjacentItem(['a', 'b'], -1, 1)).toBeNull()
    expect(swapAdjacentItem(['a', 'b'], 2, -1)).toBeNull()
  })

  it('supports falsy item values when swapping', () => {
    expect(swapAdjacentItem([0, '', false, null], 0, 1)).toEqual(['', 0, false, null])
    expect(swapAdjacentItem([0, '', false, null], 2, 1)).toEqual([0, '', null, false])
  })
})
