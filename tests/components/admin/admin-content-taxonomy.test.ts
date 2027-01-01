import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import AdminContentTaxonomy from '../../../app/components/admin/content/AdminContentTaxonomy.vue'
import AdminDocumentCategories from '../../../app/components/admin/documentation/AdminDocumentCategories.vue'
import type { ContentTaxonomyTerm } from '../../../app/features/content/api/taxonomy'

const taxonomyApi = vi.hoisted(() => ({
  fetchAdminTaxonomy: vi.fn(),
  createAdminTaxonomyTerm: vi.fn(),
  updateAdminTaxonomyTerm: vi.fn(),
  deleteAdminTaxonomyTerm: vi.fn()
}))
vi.mock('../../../app/features/content/api/taxonomyAdmin', () => taxonomyApi)

const docApi = vi.hoisted(() => ({
  fetchDocumentCategories: vi.fn(),
  saveDocumentCategory: vi.fn(),
  deleteDocumentCategory: vi.fn()
}))
vi.mock('../../../app/features/content/api/documentation', () => docApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

vi.mock('../../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => ({ sessionKey: ref('admin:1') })
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="typeof to === \'string\' ? to : to.path"><slot /></a>' },
    Teleport: true
  }
}

const sampleTerms: ContentTaxonomyTerm[] = [
  {
    id: '103',
    articleType: 'VIDEO',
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
    articleType: 'VIDEO',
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
    articleType: 'VIDEO',
    key: 'pmv',
    nameZh: '音乐剪辑',
    nameEn: 'PMV',
    description: null,
    parentId: null,
    active: false,
    position: 30
  }
]

describe('Unified Work Categories Collapsible Tree-Table and Document Categories pages', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    setMockRoute({ path: '/admin/content/taxonomy', query: {} })
    Object.values(taxonomyApi).forEach(fn => fn.mockReset())
    Object.values(docApi).forEach(fn => fn.mockReset())
    Object.values(feedback).forEach(fn => fn.mockReset())
  })

  it('uses defineAsyncComponent for AdminIconPicker without a static import', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'app/components/admin/content/AdminContentTaxonomy.vue'),
      'utf8'
    )
    expect(source).not.toMatch(/^\s*import\s+[^\n]*AdminIconPicker\.vue/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'../AdminIconPicker.vue\'))')
  })

  it('renders Work Categories as an integrated collapsible tree-table under the five main partitions with inline child creation and leaf deletion', async () => {
    taxonomyApi.fetchAdminTaxonomy.mockResolvedValue({ terms: sampleTerms })
    taxonomyApi.createAdminTaxonomyTerm.mockResolvedValueOnce(undefined)
    taxonomyApi.deleteAdminTaxonomyTerm.mockResolvedValueOnce(undefined)

    const wrapper = mount(AdminContentTaxonomy, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="admin-taxonomy-toolbar-tab-ALL"]').text()).toContain('3')
    expect(wrapper.find('[data-testid="admin-taxonomy-toolbar-search"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-taxonomy-partition-VIDEO"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-taxonomy-partition-GAME"]').exists()).toBe(true)

    const tableText = wrapper.get('[data-testid="admin-taxonomy-terms-table"]').text()
    expect(tableText).toContain('同人动画')
    expect(tableText).toContain('手书分镜')
    expect(tableText).toContain('音乐剪辑')

    // 折叠主分区后隐藏其下子分类，再次点击展开恢复
    await wrapper.get('[data-testid="admin-taxonomy-toggle-partition-VIDEO"]').trigger('click')
    expect(wrapper.find('[data-testid="admin-taxonomy-term-row-101"]').exists()).toBe(false)
    await wrapper.get('[data-testid="admin-taxonomy-toggle-partition-VIDEO"]').trigger('click')
    expect(wrapper.find('[data-testid="admin-taxonomy-term-row-101"]').exists()).toBe(true)

    // 从主分区行内直接新增一级子分类并可视化选择图标
    expect(wrapper.find('[data-testid="admin-taxonomy-term-icon-trigger"]').exists()).toBe(false)
    await wrapper.get('[data-testid="admin-taxonomy-add-under-partition-VIDEO"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    await wrapper.get('[data-testid="admin-taxonomy-term-key"]').setValue('sfm')
    await wrapper.get('[data-testid="admin-taxonomy-term-name-zh"]').setValue('3D 动画')
    await wrapper.get('[data-testid="admin-taxonomy-term-name-en"]').setValue('3D Animation')
    await wrapper.get('[data-testid="admin-taxonomy-term-icon-trigger"]').trigger('click')
    await wrapper.get('[data-testid="admin-taxonomy-term-icon-option-i-lucide-film"]').trigger('click')
    await wrapper.get('[data-testid="admin-taxonomy-term-save"]').trigger('click')
    await flushPromises()

    expect(taxonomyApi.createAdminTaxonomyTerm).toHaveBeenCalledWith(
      'VIDEO',
      expect.objectContaining({
        key: 'sfm',
        nameZh: '3D 动画',
        nameEn: '3D Animation',
        icon: 'i-lucide-film',
        parentId: null
      }),
      expect.any(Object)
    )
    expect(feedback.success).toHaveBeenCalledWith('分类已创建')

    // 含有子分类的父节点（101）禁用删除，叶子节点（102）可删除
    expect(wrapper.get('[data-testid="admin-taxonomy-delete-101"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="admin-taxonomy-delete-102"]').attributes('disabled')).toBeUndefined()
    wrapper.unmount()
  })

  it('renders Document Categories as a dedicated single-table page with create flow', async () => {
    setMockRoute({ path: '/admin/content/document-categories', query: {} })
    docApi.fetchDocumentCategories.mockResolvedValue([
      { id: '1', slug: 'start', title: '开始使用', description: '入门说明', position: 10, version: 0 }
    ])
    docApi.saveDocumentCategory.mockResolvedValueOnce({
      id: '2', slug: 'resources', title: '资源管理', description: '', position: 20, version: 0
    })

    const wrapper = mount(AdminDocumentCategories, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="admin-document-categories-table"]').text()).toContain('开始使用')
    expect(wrapper.find('[data-testid="admin-document-categories-search"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="document-categories-goto-docs"]').exists()).toBe(false)

    await wrapper.get('[data-testid="document-category-new"]').trigger('click')
    await wrapper.get('[data-testid="document-category-title"]').setValue('资源管理')
    await wrapper.get('[data-testid="document-category-slug"]').setValue('resources')
    await wrapper.get('[data-testid="document-category-save"]').trigger('click')
    await flushPromises()

    expect(docApi.saveDocumentCategory).toHaveBeenCalledWith(
      null,
      expect.objectContaining({ title: '资源管理', slug: 'resources' }),
      expect.any(Object)
    )
    expect(feedback.success).toHaveBeenCalledWith('分类已保存')
    wrapper.unmount()
  })
})
