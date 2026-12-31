/**
 * WCAG 2.2 SC 1.3.1 (Info and Relationships) & SC 4.1.2 (Name, Role, Value) 回归守卫：
 * - 验证全部五处数据表（DataTable、AdminProductDetailDialog SKU 表、OpenApiEndpointCard 参数/请求体/响应表）
 *   均提供 th[scope="col"] 与可编程无障碍名称；
 * - 验证管理端三处导航按钮（DocumentationManager 新建/编辑、AdminSystemSectionPanel 全部设置）
 *   使用 <NuxtLink custom> 扁平化为单一交互控件，不再将 Material Web 按钮嵌套在 <a> 内。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { computed, defineComponent, h, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import DataTable from '../../app/components/admin/DataTable.vue'
import AdminProductDetailDialog from '../../app/components/admin/commerce/AdminProductDetailDialog.vue'
import OpenApiEndpointCard from '../../app/components/documentation/OpenApiEndpointCard.vue'
import DocumentationManager from '../../app/components/admin/documentation/DocumentationManager.vue'
import AdminSystemSectionPanel from '../../app/components/admin/system/AdminSystemSectionPanel.vue'
import { buildOpenApiReferenceCatalog } from '../../app/features/content/presentation/openApiReference'
import { adminSettingsCatalog } from '../../app/config/adminSettingsCatalog'
import type { AdminProduct } from '../../app/features/commerce/model/product'
import type { DocumentSummary } from '../../app/features/content/model/documentation'

const navigateSpy = vi.hoisted(() => vi.fn())

const docState = vi.hoisted(() => ({
  keyword: null as unknown,
  selectedCategory: null as unknown,
  page: null as unknown,
  totalPages: null as unknown,
  totalElements: null as unknown,
  categories: null as unknown,
  documents: null as unknown,
  loading: null as unknown,
  failed: null as unknown,
  showFilters: null as unknown,
  saving: null as unknown,
  pendingDelete: null as unknown
}))

vi.mock('../../app/composables/content/useDocumentationManager', () => ({
  useDocumentationManager: () => ({
    keyword: docState.keyword,
    selectedCategory: docState.selectedCategory,
    page: docState.page,
    totalPages: docState.totalPages,
    totalElements: docState.totalElements,
    categories: docState.categories,
    documents: docState.documents,
    loading: docState.loading,
    failed: docState.failed,
    showFilters: docState.showFilters,
    saving: docState.saving,
    pendingDelete: docState.pendingDelete,
    load: vi.fn(),
    search: vi.fn(),
    removeDocument: vi.fn(),
    cancelDelete: vi.fn(),
    confirmDelete: vi.fn()
  })
}))

const adminSysMock = vi.hoisted(() => ({
  loadAll: vi.fn(async () => {}),
  save: vi.fn(async () => true),
  getSection: vi.fn(() => ({})),
  hasSecret: vi.fn(() => false),
  loaded: null as unknown,
  pending: null as unknown,
  error: null as unknown
}))

vi.mock('../../app/composables/admin/useAdminSystemConfig', () => ({
  useAdminSystemConfig: () => adminSysMock
}))

vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => ({
    isAdministrator: computed(() => true),
    sessionKey: ref('admin-session')
  })
}))

const NuxtLinkStub = defineComponent({
  name: 'NuxtLink',
  props: {
    to: { type: String, required: true },
    custom: { type: Boolean, default: false }
  },
  setup(props, { slots, attrs }) {
    return () => {
      if (props.custom) {
        return slots.default?.({
          href: props.to,
          navigate: (event?: MouseEvent) => {
            event?.preventDefault()
            navigateSpy(props.to)
          }
        })
      }
      return h('a', { ...attrs, href: props.to }, slots.default?.())
    }
  }
})

const globalStubs = {
  UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
  NuxtLink: NuxtLinkStub,
  Teleport: true
}

function sampleProductWithSkus(): AdminProduct {
  return {
    id: '101',
    merchantId: '7',
    categoryId: null,
    title: '帆布托特包',
    subtitle: '限量周边',
    description: null,
    coverUrl: null,
    videoUrl: null,
    imageUrls: [],
    attributes: [],
    status: 'IN_REVIEW',
    reviewNote: null,
    reviewedAt: null,
    listedAt: null,
    reviewerUserId: null,
    skus: [
      {
        id: '21',
        skuCode: 'BAG-01',
        displayName: '米白色',
        imageUrl: null,
        priceAmount: '59.00',
        pricePoints: null,
        regularPriceAmount: '59.00',
        regularPricePoints: null,
        originalAmount: '79.00',
        stockQuantity: 15,
        position: 0,
        active: true,
        acceptsMoney: true,
        acceptsPoints: false
      }
    ]
  }
}

describe('WCAG 2.2 SC 1.3.1 table semantics & SC 4.1.2 flattened link buttons', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    navigateSpy.mockReset()

    docState.keyword = ref('')
    docState.selectedCategory = ref('')
    docState.page = ref(0)
    docState.totalPages = ref(1)
    docState.totalElements = ref(1)
    docState.categories = ref([{ id: 'c1', title: '指南', slug: 'guides', position: 0 }])
    docState.documents = ref<DocumentSummary[]>([
      {
        id: 'doc-42',
        categoryId: 'c1',
        categoryTitle: '指南',
        slug: 'getting-started',
        title: '快速开始',
        summary: '',
        status: 'PUBLISHED',
        position: 0,
        version: 1,
        updatedAt: '2026-12-20T00:00:00Z'
      }
    ])
    docState.loading = ref(false)
    docState.failed = ref(false)
    docState.showFilters = ref(true)
    docState.saving = ref(false)
    docState.pendingDelete = ref(null)

    adminSysMock.loaded = ref(true)
    adminSysMock.pending = ref(false)
    adminSysMock.error = ref(null)
    adminSysMock.loadAll.mockClear()
  })

  it('adds scope="col" and accessible naming (fallback, ariaLabel, ariaLabelledby, sr-only caption) to DataTable', async () => {
    const columns = [
      { key: 'title', label: '标题' },
      { key: 'status', label: '状态' }
    ]
    const rows = [{ id: '1', title: '条目一', status: '正常' }]

    // Default localized fallback aria-label
    const wrapper = mount(DataTable, {
      props: { columns, rows, emptyText: '暂无数据' },
      global: { stubs: globalStubs }
    })

    const table = wrapper.get('table')
    const headers = wrapper.findAll('thead th')
    expect(headers).toHaveLength(2)
    for (const th of headers) {
      expect(th.attributes('scope')).toBe('col')
    }
    expect(table.attributes('aria-label')?.trim().length).toBeGreaterThan(0)
    expect(table.attributes('aria-labelledby')).toBeUndefined()
    expect(wrapper.find('table > caption').exists()).toBe(false)

    // Explicit ariaLabel overrides fallback
    await wrapper.setProps({ ariaLabel: '文档列表' })
    expect(table.attributes('aria-label')).toBe('文档列表')
    expect(table.attributes('aria-labelledby')).toBeUndefined()

    // Explicit ariaLabelledby suppresses aria-label
    await wrapper.setProps({ ariaLabel: undefined, ariaLabelledby: 'custom-table-heading' })
    expect(table.attributes('aria-labelledby')).toBe('custom-table-heading')
    expect(table.attributes('aria-label')).toBeUndefined()

    // Explicit caption renders sr-only <caption> and suppresses aria-label / aria-labelledby
    await wrapper.setProps({ caption: '商品规格列表' })
    const caption = wrapper.get('table > caption')
    expect(caption.classes()).toContain('sr-only')
    expect(caption.text()).toBe('商品规格列表')
    expect(table.attributes('aria-label')).toBeUndefined()
    expect(table.attributes('aria-labelledby')).toBeUndefined()
    wrapper.unmount()
  })

  it('adds scope="col" and aria-labelledby to the SKU table in AdminProductDetailDialog', () => {
    const wrapper = mount(AdminProductDetailDialog, {
      props: { product: sampleProductWithSkus(), busy: false },
      global: { stubs: globalStubs }
    })

    const table = wrapper.get('table[data-testid="admin-product-detail-skus"]')
    const headers = table.findAll('thead th')
    expect(headers).toHaveLength(6)
    for (const th of headers) {
      expect(th.attributes('scope')).toBe('col')
    }

    const labelledBy = table.attributes('aria-labelledby')
    expect(labelledBy).toBeTruthy()
    const heading = wrapper.get(`#${CSS.escape(labelledBy!)}`)
    expect(heading.element.tagName).toBe('H3')
    expect(heading.text().trim().length).toBeGreaterThan(0)
    wrapper.unmount()
  })

  it('adds scope="col" and accessible names to parameter, request body, and response tables in OpenApiEndpointCard', async () => {
    const catalog = buildOpenApiReferenceCatalog({
      openapi: '3.0.1',
      info: { title: 'Test OpenAPI', version: '1.0.0' },
      tags: [{ 'name': '测试模块', 'description': '测试', 'x-domain': 'content' }],
      paths: {
        '/api/v1/items/{itemId}': {
          post: {
            'tags': ['测试模块'],
            'summary': '更新条目',
            'operationId': 'Items_update',
            'x-domain': 'content',
            'x-url-access': 'USER',
            'parameters': [
              { name: 'itemId', in: 'path', required: true, schema: { type: 'string' } }
            ],
            'requestBody': {
              required: true,
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    required: ['title'],
                    properties: {
                      title: { type: 'string' }
                    }
                  }
                }
              }
            },
            'responses': {
              200: {
                description: 'OK',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        data: {
                          type: 'object',
                          properties: {
                            id: { type: 'string' }
                          }
                        }
                      }
                    }
                  }
                }
              },
              400: {
                description: 'Bad Request',
                content: {
                  'application/problem+json': {
                    schema: {
                      type: 'object',
                      properties: {
                        detail: { type: 'string' }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    })

    const endpoint = catalog.domains[0]!.endpoints[0]!
    const wrapper = mount(OpenApiEndpointCard, {
      props: { endpoint, schemas: catalog.schemas },
      global: { stubs: globalStubs }
    })

    await wrapper.get('.openapi-card__trigger').trigger('click')
    const tables = wrapper.findAll('table.openapi-table')
    expect(tables).toHaveLength(4) // 1 parameters + 1 requestBody + 2 responses

    for (const table of tables) {
      const ths = table.findAll('thead th')
      expect(ths).toHaveLength(3)
      for (const th of ths) {
        expect(th.attributes('scope')).toBe('col')
      }
    }

    // Parameters table linked to its <h4> heading via aria-labelledby
    const paramsLabelId = tables[0]!.attributes('aria-labelledby')
    expect(paramsLabelId).toBeTruthy()
    const paramsHeading = wrapper.get(`#${CSS.escape(paramsLabelId!)}`)
    expect(paramsHeading.element.tagName).toBe('H4')

    // Request body table linked to its <h4> heading via aria-labelledby
    const requestBodyLabelId = tables[1]!.attributes('aria-labelledby')
    expect(requestBodyLabelId).toBeTruthy()
    const requestBodyHeading = wrapper.get(`#${CSS.escape(requestBodyLabelId!)}`)
    expect(requestBodyHeading.element.tagName).toBe('H4')

    // Response tables have status-specific aria-label attributes
    expect(tables[2]!.attributes('aria-label')).toContain('200')
    expect(tables[3]!.attributes('aria-label')).toContain('400')
    wrapper.unmount()
  })

  it('flattens both link buttons and labels DataTable in DocumentationManager', async () => {
    const wrapper = mount(DocumentationManager, {
      global: { stubs: globalStubs }
    })
    await flushPromises()

    // No nested Material Web buttons inside <a>
    expect(wrapper.find('a md-filled-button, a md-text-button').exists()).toBe(false)

    // New document button uses single-control href + navigate without type="button"
    const newBtn = wrapper.get('[data-testid="document-new"]')
    expect(newBtn.element.tagName.toLowerCase()).toBe('md-filled-button')
    expect(newBtn.attributes('href')).toBe('/admin/content/documents/new')
    expect(newBtn.attributes('type')).toBeUndefined()
    await newBtn.trigger('click')
    expect(navigateSpy).toHaveBeenCalledWith('/admin/content/documents/new')

    // Row edit button uses single-control href + navigate without type="button"
    const editBtn = wrapper.findAll('md-text-button').find(btn => btn.attributes('href') === '/admin/content/documents/doc-42')
    expect(editBtn).toBeDefined()
    expect(editBtn!.attributes('type')).toBeUndefined()
    await editBtn!.trigger('click')
    expect(navigateSpy).toHaveBeenCalledWith('/admin/content/documents/doc-42')

    // Documentation DataTable has an explicit accessible name and scoped column headers
    const table = wrapper.get('table')
    expect(table.attributes('aria-label')?.trim().length).toBeGreaterThan(0)
    for (const th of table.findAll('thead th')) {
      expect(th.attributes('scope')).toBe('col')
    }
    wrapper.unmount()
  })

  it('flattens the all-settings link button in AdminSystemSectionPanel without nesting in an anchor', async () => {
    const entry = adminSettingsCatalog.find(item => item.id === 'site-basics') ?? adminSettingsCatalog[0]!
    const wrapper = mount(AdminSystemSectionPanel, {
      props: { entry },
      global: {
        stubs: {
          ...globalStubs,
          AdminSettingsRail: true,
          UnsavedChangesGuard: true
        }
      }
    })
    await flushPromises()

    // No nested Material Web button inside <a>
    expect(wrapper.find('a md-text-button, a md-filled-button').exists()).toBe(false)

    // All-settings control is a single md-text-button with href, responsive classes, and no type="button"
    const allSettingsBtn = wrapper.findAll('md-text-button').find(btn => btn.attributes('href') === '/admin/system')
    expect(allSettingsBtn).toBeDefined()
    expect(allSettingsBtn!.attributes('type')).toBeUndefined()
    expect(allSettingsBtn!.classes()).toContain('hidden')
    expect(allSettingsBtn!.classes()).toContain('xl:inline-flex')

    await allSettingsBtn!.trigger('click')
    expect(navigateSpy).toHaveBeenCalledWith('/admin/system')
    wrapper.unmount()
  })
})
