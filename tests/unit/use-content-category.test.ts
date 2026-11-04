import { flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks, useI18n } from '#imports'
import type { ContentTaxonomyCatalog } from '../../app/features/content/api/content-taxonomy'
// vitest 会把下面的 vi.mock 提升到所有 import 之上，故顶部静态导入即可拿到桩件。
import { useContentCategory } from '../../app/composables/content/useContentCategory'

const fetchMock = vi.hoisted(() => vi.fn<() => Promise<ContentTaxonomyCatalog>>())
vi.mock('../../app/features/content/api/content-taxonomy', () => ({ fetchContentTaxonomy: fetchMock }))

function catalog(): ContentTaxonomyCatalog {
  return {
    dimensions: [
      {
        id: '1', articleType: 'VIDEO', key: 'genre', nameZh: '题材', nameEn: 'Genre',
        description: null, selectionMode: 'SINGLE', active: true, position: 0,
        terms: [
          { id: '10', dimensionId: '1', key: 'anim', nameZh: '动画', nameEn: 'Animation', description: '官方与同人动画', parentId: null, active: true, position: 0 },
          { id: '11', dimensionId: '1', key: 'pmv', nameZh: '音乐剪辑', nameEn: 'PMV / AMV', description: null, parentId: null, active: true, position: 1 }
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

describe('useContentCategory', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    fetchMock.mockReset().mockResolvedValue(catalog())
  })

  it('exposes the section mapping for the given content type', () => {
    const { section } = useContentCategory('VIDEO', ref('anim'))
    expect(section).toEqual({ navKey: 'video', path: '/video', labelKey: 'nav.items.video' })
  })

  it('resolves the term by key, localizes the name, and surfaces the description', async () => {
    const { name, description, found, active } = useContentCategory('VIDEO', ref('anim'))
    await flushPromises()

    expect(active.value).toBe(true)
    expect(found.value).toBe(true)
    expect(name.value).toBe('动画')
    expect(description.value).toBe('官方与同人动画')

    useI18n().setLocale('en-US')
    expect(name.value).toBe('Animation')
  })

  it('returns not-found (empty name, no throw) for an unknown key', async () => {
    const { name, description, found } = useContentCategory('VIDEO', ref('missing'))
    await flushPromises()

    expect(found.value).toBe(false)
    expect(name.value).toBe('')
    expect(description.value).toBeNull()
  })

  it('does not resolve a term that belongs to a different section', async () => {
    // 'anim' 属于 VIDEO；在 MUSIC 下查询应当落空，避免跨分区串味
    const { found } = useContentCategory('MUSIC', ref('anim'))
    await flushPromises()
    expect(found.value).toBe(false)
  })

  it('is inactive when no category key is present', async () => {
    const { active, found } = useContentCategory('VIDEO', ref(''))
    await flushPromises()
    expect(active.value).toBe(false)
    expect(found.value).toBe(false)
  })
})
