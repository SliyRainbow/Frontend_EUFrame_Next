import { flushPromises } from '@vue/test-utils'
import { resetNuxtImportMocks, useI18n } from '#imports'
import type { ContentTaxonomyCatalog } from '../../app/features/content/api/content-taxonomy'
// vitest 会把下面的 vi.mock 提升到所有 import 之上，故顶部静态导入即可拿到桩件。
import { useContentTaxonomyNav } from '../../app/composables/content/useContentTaxonomyNav'

const fetchMock = vi.hoisted(() => vi.fn<() => Promise<ContentTaxonomyCatalog>>())
vi.mock('../../app/features/content/api/content-taxonomy', () => ({ fetchContentTaxonomy: fetchMock }))

function catalog(): ContentTaxonomyCatalog {
  return {
    dimensions: [
      {
        id: '1', articleType: 'VIDEO', key: 'genre', nameZh: '题材', nameEn: 'Genre',
        description: null, selectionMode: 'SINGLE', active: true, position: 0,
        terms: [
          { id: '10', dimensionId: '1', key: 'anim', nameZh: '动画', nameEn: 'Animation', description: null, parentId: null, active: true, position: 0 },
          { id: '11', dimensionId: '1', key: 'mmv', nameZh: '音MV', nameEn: 'MMV', description: null, parentId: null, active: true, position: 1 }
        ]
      },
      {
        id: '2', articleType: 'MUSIC', key: 'style', nameZh: '风格', nameEn: 'Style',
        description: null, selectionMode: 'SINGLE', active: true, position: 0,
        terms: [
          { id: '20', dimensionId: '2', key: 'ost', nameZh: '原声', nameEn: 'OST', description: null, parentId: null, active: true, position: 0 }
        ]
      }
    ]
  }
}

describe('useContentTaxonomyNav', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    fetchMock.mockReset().mockResolvedValue(catalog())
  })

  it('builds an "all" entry plus one child per term, keyed by nav key with query highlight', async () => {
    const { childrenByNavKey } = useContentTaxonomyNav()
    await flushPromises()

    const video = childrenByNavKey.value.video ?? []
    expect(video[0]).toMatchObject({ key: 'video-cat-all', to: '/video', absentQuery: ['category'], labelKey: 'taxonomy.allCategories' })
    expect(video.slice(1)).toEqual([
      { key: 'video-cat-anim', to: '/video?category=anim', activeQuery: { category: 'anim' }, label: '动画' },
      { key: 'video-cat-mmv', to: '/video?category=mmv', activeQuery: { category: 'mmv' }, label: '音MV' }
    ])
    // MUSIC 维度映射到导航项 key "music"
    expect(childrenByNavKey.value.music?.map(child => child.key)).toEqual(['music-cat-all', 'music-cat-ost'])
    // 无 term 的分区不产出子项
    expect(childrenByNavKey.value.gallery).toBeUndefined()
    expect(childrenByNavKey.value.literature).toBeUndefined()
    expect(childrenByNavKey.value.games).toBeUndefined()
  })

  it('localizes term labels from the active locale', async () => {
    const { childrenByNavKey } = useContentTaxonomyNav()
    await flushPromises()

    expect(childrenByNavKey.value.video?.[1]?.label).toBe('动画')
    useI18n().setLocale('en-US')
    expect(childrenByNavKey.value.video?.[1]?.label).toBe('Animation')
  })
})
