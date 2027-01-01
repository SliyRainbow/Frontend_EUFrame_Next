import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useDownloadPolicyEditor } from '../../app/composables/content/useDownloadPolicyEditor'
import {
  DOWNLOAD_POLICIES,
  type ContentDownloadSettings,
  type DownloadPolicy
} from '../../app/features/content/model/downloadSettings'

describe('useDownloadPolicyEditor', () => {
  it('maps every DOWNLOAD_POLICIES mode to an option with its localized label', () => {
    const editor = useDownloadPolicyEditor({
      settings: undefined,
      onUpdate: vi.fn<(assetId: string, policy: DownloadPolicy) => void>()
    })

    expect(editor.downloadOptions.value.map(option => option.value)).toEqual([...DOWNLOAD_POLICIES])
    expect(editor.downloadOptions.value.every(option => option.label.trim().length > 0)).toBe(true)
    expect(editor.downloadOptions.value.every(option => !option.label.startsWith('download.settings.policies.'))).toBe(true)
  })

  it('resolves each policy mode reactively and defaults missing or empty assets to ALLOW', () => {
    const settings = ref<ContentDownloadSettings | undefined>(undefined)
    const editor = useDownloadPolicyEditor({
      settings,
      onUpdate: vi.fn<(assetId: string, policy: DownloadPolicy) => void>()
    })

    expect(editor.policyOf('asset-1')).toBe('ALLOW')
    expect(editor.policyOf(undefined)).toBe('ALLOW')
    expect(editor.policyOf('')).toBe('ALLOW')

    settings.value = {
      resources: [
        { assetId: 'asset-allow', policy: 'ALLOW' },
        { assetId: 'asset-disabled', policy: 'DISABLED' },
        { assetId: 'asset-signin', policy: 'SIGNIN' },
        { assetId: 'asset-reply', policy: 'REPLY' },
        { assetId: 'asset-pass', policy: 'PASS' }
      ],
      ebookPolicy: 'ALLOW'
    }

    expect(editor.policyOf('asset-allow')).toBe('ALLOW')
    expect(editor.policyOf('asset-disabled')).toBe('DISABLED')
    expect(editor.policyOf('asset-signin')).toBe('SIGNIN')
    expect(editor.policyOf('asset-reply')).toBe('REPLY')
    expect(editor.policyOf('asset-pass')).toBe('PASS')
    expect(editor.policyOf('asset-unknown')).toBe('ALLOW')
    expect(editor.policyOf(undefined)).toBe('ALLOW')
  })

  it('emits onUpdate for every valid policy transition and ignores invalid asset ids or policies', () => {
    const onUpdate = vi.fn<(assetId: string, policy: DownloadPolicy) => void>()
    const editor = useDownloadPolicyEditor({
      settings: () => ({ resources: [{ assetId: 'asset-1', policy: 'ALLOW' }], ebookPolicy: 'ALLOW' }),
      onUpdate
    })

    const transitions: DownloadPolicy[] = ['DISABLED', 'SIGNIN', 'REPLY', 'PASS', 'ALLOW']
    for (const next of transitions) {
      editor.setPolicy('asset-1', next)
    }

    expect(onUpdate.mock.calls).toEqual([
      ['asset-1', 'DISABLED'],
      ['asset-1', 'SIGNIN'],
      ['asset-1', 'REPLY'],
      ['asset-1', 'PASS'],
      ['asset-1', 'ALLOW']
    ])

    onUpdate.mockClear()
    editor.setPolicy(undefined, 'PASS')
    editor.setPolicy('', 'PASS')
    editor.setPolicy('asset-1', 'MIXED')
    editor.setPolicy('asset-1', 'INVALID')
    editor.setPolicy('asset-1', '')
    expect(onUpdate).not.toHaveBeenCalled()
  })

  it('computes uniform and mixed batch policies across asset lists', () => {
    const settings = ref<ContentDownloadSettings | undefined>({
      resources: [
        { assetId: 'img-1', policy: 'PASS' },
        { assetId: 'img-2', policy: 'PASS' },
        { assetId: 'img-3', policy: 'REPLY' }
      ],
      ebookPolicy: 'ALLOW'
    })
    const editor = useDownloadPolicyEditor({
      settings: () => settings.value,
      onUpdate: vi.fn<(assetId: string, policy: DownloadPolicy) => void>()
    })

    expect(editor.resolveBatchPolicy([])).toBe('ALLOW')
    expect(editor.resolveBatchPolicy(['img-1', 'img-2'])).toBe('PASS')
    expect(editor.resolveBatchPolicy(['img-1', 'img-3'])).toBe('MIXED')
    expect(editor.resolveBatchPolicy(['img-unconfigured-1', 'img-unconfigured-2'])).toBe('ALLOW')
    expect(editor.resolveBatchPolicy(['img-1', 'img-unconfigured-1'])).toBe('MIXED')
  })

  it('dispatches onBatchUpdate with filtered asset ids only for valid policies', () => {
    const onBatchUpdate = vi.fn<(assetIds: string[], policy: DownloadPolicy) => void>()
    const editor = useDownloadPolicyEditor({
      settings: undefined,
      onUpdate: vi.fn<(assetId: string, policy: DownloadPolicy) => void>(),
      onBatchUpdate
    })

    editor.setBatchPolicy(['img-1', '', undefined, 'img-2'], 'SIGNIN')
    editor.setBatchPolicy(['img-1', 'img-2'], 'PASS')
    expect(onBatchUpdate.mock.calls).toEqual([
      [['img-1', 'img-2'], 'SIGNIN'],
      [['img-1', 'img-2'], 'PASS']
    ])

    onBatchUpdate.mockClear()
    editor.setBatchPolicy([], 'PASS')
    editor.setBatchPolicy(['', undefined], 'PASS')
    editor.setBatchPolicy(['img-1', 'img-2'], 'MIXED')
    editor.setBatchPolicy(['img-1', 'img-2'], 'UNKNOWN')
    expect(onBatchUpdate).not.toHaveBeenCalled()
  })

  it('safely ignores setBatchPolicy when onBatchUpdate is not provided', () => {
    const onUpdate = vi.fn<(assetId: string, policy: DownloadPolicy) => void>()
    const editor = useDownloadPolicyEditor({
      settings: undefined,
      onUpdate
    })

    expect(() => editor.setBatchPolicy(['img-1'], 'PASS')).not.toThrow()
    expect(onUpdate).not.toHaveBeenCalled()
  })
})
