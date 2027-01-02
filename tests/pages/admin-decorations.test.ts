/**
 * 后台「装扮商城管理」页：列出目录项，延迟加载装扮编辑弹窗，直到点击新建或编辑才加载并挂载。
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import DecorationsPage from '../../app/pages/admin/operations/decorations.vue'
import type { CatalogItem, CatalogPage } from '../../app/features/decoration/api/admin'

const api = vi.hoisted(() => ({
  fetchCatalog: vi.fn(),
  deleteCatalogItem: vi.fn(),
  createCatalogItem: vi.fn(),
  updateCatalogItem: vi.fn()
}))
vi.mock('../../app/features/decoration/api/admin', () => api)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const uploads = vi.hoisted(() => ({ upload: vi.fn(), init: vi.fn() }))
vi.mock('../../app/composables/ui/useFileUpload', async () => {
  const { computed, ref } = await import('vue')
  return {
    useFileUpload: () => {
      uploads.init()
      return { upload: uploads.upload, uploading: ref(false), accept: computed(() => 'image/png,image/webp') }
    }
  }
})

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' }, Teleport: true } }

function catalogItem(overrides: Partial<CatalogItem> = {}): CatalogItem {
  return {
    id: '1',
    kind: 'AVATAR_FRAME',
    name: '樱花框',
    description: null,
    imageUrl: '/api/uploads/frames/sakura.png',
    titleText: null,
    color: null,
    pricePoints: 500,
    durationDays: 30,
    listed: false,
    sortOrder: 0,
    ownerCount: 0,
    ...overrides
  }
}

function catalogPage(content: CatalogItem[]): CatalogPage {
  return { content, totalElements: content.length, totalPages: 1, number: 0, size: 20 }
}

describe('admin decorations page', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const spy of Object.values(api)) spy.mockReset()
    uploads.upload.mockReset()
    uploads.init.mockReset()
    feedback.success.mockClear()
  })

  it('defers mounting AdminDecorationDialog and upload composable until create or edit is clicked', async () => {
    const item = catalogItem({ id: '7', name: '星河框' })
    api.fetchCatalog.mockResolvedValue(catalogPage([item]))

    const wrapper = mount(DecorationsPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="admin-decorations-table"]').text()).toContain('星河框')
    expect(wrapper.find('[data-testid="admin-decoration-dialog"]').exists()).toBe(false)
    expect(uploads.init).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="admin-decorations-create"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="admin-decoration-dialog"]').exists()).toBe(true)
    expect(uploads.init).toHaveBeenCalledTimes(1)
  })

  it('lazy-loads AdminDecorationDialog via defineAsyncComponent and latches mounting with v-if', () => {
    const source = readFileSync(resolve(process.cwd(), 'app/components/admin/operations/AdminDecorationsPanel.vue'), 'utf8')
    expect(source).not.toMatch(/import\s+AdminDecorationDialog\s+from\s+['"]\.\.\/AdminDecorationDialog\.vue['"]/)
    expect(source).toContain('defineAsyncComponent(() => import(\'../AdminDecorationDialog.vue\'))')
    expect(source).toContain('v-if="dialogMounted"')
  })
})
