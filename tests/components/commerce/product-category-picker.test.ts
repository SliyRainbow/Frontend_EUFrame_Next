/**
 * 商品分类选择。
 *
 * 钉住：「不分类」+ 启用中的分类（顶层在前、子分类写成「父 / 子」紧随其后）；选中交回 id、
 * 选「不分类」交回 null；当前分类已停用时提示并改成「不分类」；分类取不到时不动原值（编辑是整体替换，
 * 这时改成「不分类」等于悄悄清掉商品的分类）。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import ProductCategoryPicker from '../../../app/components/commerce/ProductCategoryPicker.vue'

const storefrontApi = vi.hoisted(() => ({ fetchStorefrontCategories: vi.fn() }))
vi.mock('../../../app/features/commerce/api/storefront', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../app/features/commerce/api/storefront')>()),
  ...storefrontApi
}))

const global = { stubs: { UIcon: { template: '<span aria-hidden="true" />' } } }

const CATEGORIES = [
  { id: '1', parentId: null, slug: 'figure', displayName: '手办', description: null },
  { id: '2', parentId: null, slug: 'acrylic', displayName: '亚克力', description: null },
  { id: '11', parentId: '1', slug: 'prize', displayName: '景品', description: null },
  { id: '21', parentId: '2', slug: 'stand', displayName: '立牌', description: null }
]

async function mountPicker(modelValue: string | null) {
  const wrapper = mount(ProductCategoryPicker, { props: { modelValue, testId: 'picker' }, global, attachTo: document.body })
  await flushPromises()
  return wrapper
}

describe('ProductCategoryPicker', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    storefrontApi.fetchStorefrontCategories.mockReset().mockResolvedValue(CATEGORIES)
  })

  it('offers "no category" and every active category, children right after their parent', async () => {
    const wrapper = await mountPicker(null)

    await wrapper.get('[role="combobox"]').trigger('click')
    expect(wrapper.findAll('[role="option"]').map(option => option.text())).toEqual(
      ['不分类', '手办', '手办 / 景品', '亚克力', '亚克力 / 立牌'])
    wrapper.unmount()
  })

  it('hands back the picked id, and null for "no category"', async () => {
    const wrapper = await mountPicker('1')
    expect(wrapper.get('[role="combobox"]').text()).toContain('手办')

    await wrapper.get('[role="combobox"]').trigger('click')
    await wrapper.findAll('[role="option"]')[4]!.trigger('pointerdown')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['21'])

    await wrapper.get('[role="combobox"]').trigger('click')
    await wrapper.findAll('[role="option"]')[0]!.trigger('pointerdown')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([null])
    wrapper.unmount()
  })

  it('switches a retired category to "no category" and says why', async () => {
    const wrapper = await mountPicker('99')

    expect(wrapper.emitted('update:modelValue')).toEqual([[null]])
    await wrapper.setProps({ modelValue: null })
    expect(wrapper.get('[data-testid="picker-retired"]').text()).toBe('原分类已停用，请重新选择')

    // 自己选过之后提示就收起来
    await wrapper.get('[role="combobox"]').trigger('click')
    await wrapper.findAll('[role="option"]')[1]!.trigger('pointerdown')
    await wrapper.setProps({ modelValue: '1' })
    expect(wrapper.find('[data-testid="picker-retired"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('leaves the current category alone when the list cannot be loaded', async () => {
    storefrontApi.fetchStorefrontCategories.mockRejectedValue(new Error('offline'))
    const wrapper = await mountPicker('12')

    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(wrapper.get('[role="combobox"]').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('保存时会保留原来的分类')
    wrapper.unmount()
  })
})
