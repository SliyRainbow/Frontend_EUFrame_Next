import { ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import AdminContentTaxonomy from '../../../app/components/admin/content/AdminContentTaxonomy.vue'
import type { ContentTaxonomyDimension } from '../../../app/features/content/api/content-taxonomy'

const taxonomyApi = vi.hoisted(() => ({
  fetchAdminTaxonomy: vi.fn(),
  createAdminTaxonomyDimension: vi.fn(),
  updateAdminTaxonomyDimension: vi.fn(),
  createAdminTaxonomyTerm: vi.fn(),
  updateAdminTaxonomyTerm: vi.fn()
}))
vi.mock('../../../app/features/content/api/content-taxonomy-admin', () => taxonomyApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

vi.mock('../../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => ({ sessionKey: ref('admin:1') })
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    Teleport: true
  }
}

const sampleDimensions: ContentTaxonomyDimension[] = [
  {
    id: '10',
    articleType: 'VIDEO',
    key: 'format',
    nameZh: '视频形式',
    nameEn: 'Video Format',
    description: '按视频制作工艺与表现形式划分',
    selectionMode: 'MULTI',
    active: true,
    position: 10,
    terms: [
      {
        id: '103',
        dimensionId: '10',
        key: 'animatic',
        nameZh: '手书分镜',
        nameEn: 'Animatic',
        description: null,
        parentId: '101',
        active: true,
        position: 20
      },
      {
        id: '101',
        dimensionId: '10',
        key: 'animation',
        nameZh: '同人动画',
        nameEn: 'Animation',
        description: '完整帧动画与短片',
        parentId: null,
        active: true,
        position: 10
      },
      {
        id: '102',
        dimensionId: '10',
        key: 'pmv',
        nameZh: '音乐剪辑',
        nameEn: 'PMV',
        description: null,
        parentId: null,
        active: false,
        position: 30
      }
    ]
  }
]

describe('AdminContentTaxonomy', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    Object.values(taxonomyApi).forEach(fn => fn.mockReset())
    Object.values(feedback).forEach(fn => fn.mockReset())
  })

  it('renders unified dimension cards and flattens child terms immediately beneath their parent', async () => {
    taxonomyApi.fetchAdminTaxonomy.mockResolvedValueOnce({ dimensions: sampleDimensions })
    const wrapper = mount(AdminContentTaxonomy, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="admin-taxonomy"]').text()).toContain('1 个维度 · 3 个子分类')
    const card = wrapper.get('[data-testid="admin-taxonomy-dimension"]')
    expect(card.text()).toContain('视频形式')
    expect(card.text()).toContain('Video Format')
    expect(card.text()).toContain('format')

    const rows = card.get('[data-testid="admin-taxonomy-terms-10"]').findAll('tbody tr')
    expect(rows).toHaveLength(3)
    expect(rows[0]!.text()).toContain('同人动画')
    expect(rows[1]!.text()).toContain('└─')
    expect(rows[1]!.text()).toContain('手书分镜')
    expect(rows[1]!.text()).toContain('同人动画')
    expect(rows[2]!.text()).toContain('音乐剪辑')
  })

  it('creates a new dimension in the active domain from the page header action', async () => {
    taxonomyApi.fetchAdminTaxonomy
      .mockResolvedValueOnce({ dimensions: [] })
      .mockResolvedValueOnce({ dimensions: sampleDimensions })
    taxonomyApi.createAdminTaxonomyDimension.mockResolvedValueOnce(undefined)

    const wrapper = mount(AdminContentTaxonomy, { global })
    await flushPromises()
    expect(wrapper.find('[data-testid="admin-taxonomy-empty"]').exists()).toBe(true)

    await wrapper.get('[data-testid="admin-taxonomy-dimension-create"]').trigger('click')
    const keyField = wrapper.get('[data-testid="admin-taxonomy-dimension-key"]')
    ;(keyField.element as HTMLInputElement).value = 'format'
    await keyField.trigger('input')

    const zhField = wrapper.get('[data-testid="admin-taxonomy-dimension-name-zh"]')
    ;(zhField.element as HTMLInputElement).value = '视频形式'
    await zhField.trigger('input')

    const dialog = wrapper.get('[data-testid="admin-taxonomy-dimension-dialog"]')
    const textFields = dialog.findAll('md-outlined-text-field')
    const enField = textFields[2]!
    ;(enField.element as HTMLInputElement).value = 'Video Format'
    await enField.trigger('input')

    await wrapper.get('[data-testid="admin-taxonomy-dimension-save"]').trigger('click')
    await flushPromises()

    expect(taxonomyApi.createAdminTaxonomyDimension).toHaveBeenCalledWith(
      'VIDEO',
      expect.objectContaining({ key: 'format', nameZh: '视频形式', nameEn: 'Video Format' }),
      expect.any(Object)
    )
    expect(feedback.success).toHaveBeenCalledWith('分类维度已创建')
  })
})
