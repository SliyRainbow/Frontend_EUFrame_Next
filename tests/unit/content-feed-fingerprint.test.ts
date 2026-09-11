import { describe, expect, it } from 'vitest'
import { buildFingerprint, sameFingerprint } from '../../app/composables/content/content-feed-runtime'

// 分类必须并入指纹，否则切换子分类会复用上一个分类的分页/缓存槽（错误结果）。
describe('content feed fingerprint category isolation', () => {
  it('treats different categories as different fingerprints', () => {
    const all = buildFingerprint({ type: 'video', sort: 'latest', size: 20, apiBase: '' }, 'canonical')
    const pmv = buildFingerprint({ type: 'video', sort: 'latest', size: 20, category: 'pmv', apiBase: '' }, 'canonical')

    expect(all.category).toBeNull()
    expect(pmv.category).toBe('pmv')
    expect(sameFingerprint(all, pmv)).toBe(false)
  })

  it('treats the same category as the same fingerprint', () => {
    const a = buildFingerprint({ type: 'video', sort: 'latest', size: 20, category: 'pmv', apiBase: '' }, 'canonical')
    const b = buildFingerprint({ type: 'video', sort: 'latest', size: 20, category: 'pmv', apiBase: '' }, 'canonical')

    expect(sameFingerprint(a, b)).toBe(true)
  })
})
