/**
 * 后台的装扮编辑框。
 *
 * 钉住：新建时选种类、编辑时种类不可改；外观字段随种类变；点过保存才亮出错误、不合规不提交；
 * 交上去的草稿只带这一种用得到的外观字段；新建带种类、编辑不带。
 */
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import AdminDecorationDialog from '../../../app/components/admin/AdminDecorationDialog.vue'
import type { CatalogItem } from '../../../app/features/decoration/api/admin'

const api = vi.hoisted(() => ({ createCatalogItem: vi.fn(), updateCatalogItem: vi.fn() }))
vi.mock('../../../app/features/decoration/api/admin', () => api)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const uploads = vi.hoisted(() => ({ upload: vi.fn() }))
vi.mock('../../../app/composables/ui/useFileUpload', async () => {
  const { computed, ref } = await import('vue')
  return { useFileUpload: () => ({ upload: uploads.upload, uploading: ref(false), accept: computed(() => 'image/png,image/webp') }) }
})

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' }, Teleport: true } }

const TITLE_ITEM: CatalogItem = {
  id: '9', kind: 'USER_TITLE', name: '元老', description: null, imageUrl: null, titleText: '元老', color: '#c27c00',
  pricePoints: 300, priceAmount: null, durationDays: null, listed: true, sortOrder: 2, ownerCount: 4
}

async function type(wrapper: VueWrapper, testId: string, value: string) {
  const field = wrapper.get(`[data-testid="${testId}"]`)
  ;(field.element as HTMLElement & { value: string }).value = value
  await field.trigger('input')
}

describe('AdminDecorationDialog', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    api.createCatalogItem.mockReset()
    api.updateCatalogItem.mockReset()
    uploads.upload.mockReset()
  })

  it('shows the fields of the chosen kind and holds errors until the first save', async () => {
    const wrapper = mount(AdminDecorationDialog, { props: { open: true, editing: null }, global })

    expect(wrapper.find('[data-testid="admin-decoration-upload"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-decoration-color"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-decoration-price-amount"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="admin-decoration-name"]').attributes('aria-invalid')).toBeUndefined()

    await wrapper.get('[data-testid="admin-decoration-save"]').trigger('click')
    expect(wrapper.get('[data-testid="admin-decoration-name"]').attributes('aria-invalid')).toBeDefined()
    expect(api.createCatalogItem).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="admin-decoration-kind-user_title"]').trigger('click')
    expect(wrapper.find('[data-testid="admin-decoration-upload"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-decoration-title-text"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-decoration-color"]').exists()).toBe(true)
  })

  it('creates a frame with the uploaded image and only the fields a frame uses', async () => {
    uploads.upload.mockResolvedValue('/api/uploads/frames/sakura.png')
    api.createCatalogItem.mockResolvedValue({ ...TITLE_ITEM, id: '10', kind: 'AVATAR_FRAME' })
    const wrapper = mount(AdminDecorationDialog, { props: { open: true, editing: null }, global })

    const input = wrapper.get('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'sakura.png', { type: 'image/png' })] })
    await input.trigger('change')
    await flushPromises()
    await type(wrapper, 'admin-decoration-name', ' 樱花 ')
    await type(wrapper, 'admin-decoration-price-points', '500')
    await wrapper.get('[data-testid="admin-decoration-save"]').trigger('click')
    await flushPromises()

    expect(api.createCatalogItem).toHaveBeenCalledWith('AVATAR_FRAME', {
      name: '樱花', description: null, imageUrl: '/api/uploads/frames/sakura.png', titleText: null, color: null,
      pricePoints: 500, priceAmount: null, durationDays: 30, listed: false, sortOrder: 0
    }, expect.anything())
    expect(wrapper.emitted('saved')).toHaveLength(1)
  })

  it('edits without letting the kind change', async () => {
    api.updateCatalogItem.mockResolvedValue(TITLE_ITEM)
    const wrapper = mount(AdminDecorationDialog, { props: { open: true, editing: TITLE_ITEM }, global })

    expect(wrapper.find('[data-testid="admin-decoration-kind-avatar_frame"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('类型：头衔（创建后不可修改）')
    await type(wrapper, 'admin-decoration-color', '#1B5E20')
    await wrapper.get('[data-testid="admin-decoration-save"]').trigger('click')
    await flushPromises()

    expect(api.updateCatalogItem).toHaveBeenCalledWith('9', expect.objectContaining({
      name: '元老', titleText: '元老', color: '#1b5e20', pricePoints: 300, durationDays: null, listed: true, sortOrder: 2
    }), expect.anything())
    expect(api.createCatalogItem).not.toHaveBeenCalled()
  })
})
