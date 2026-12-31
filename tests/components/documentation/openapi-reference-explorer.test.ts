import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import DocumentationReader from '../../../app/components/documentation/DocumentationReader.vue'
import OpenApiReferenceExplorer from '../../../app/components/documentation/OpenApiReferenceExplorer.vue'
import { buildOpenApiReferenceCatalog } from '../../../app/features/content/presentation/openApiReference'

const stubs = {
  NuxtLink: {
    props: ['to'],
    template: '<a :href="to"><slot /></a>'
  },
  UIcon: {
    props: ['name'],
    template: '<span :data-icon="name" />'
  }
}

const sampleCatalog = buildOpenApiReferenceCatalog({
  openapi: '3.0.1',
  info: { title: 'EUFrame Community Open API', version: '1.1.0', description: '全站开放接口规范' },
  tags: [
    { 'name': '内容作品与创作', 'description': '作品接口', 'x-domain': 'content' },
    { 'name': '商户入驻与店铺履约', 'description': '商户接口', 'x-domain': 'merchant' }
  ],
  paths: {
    '/api/v1/content/feed': {
      get: {
        'tags': ['内容作品与创作'],
        'summary': '分页查询分区作品内容流',
        'operationId': 'ContentFeed_getFeed',
        'x-domain': 'content',
        'x-url-access': 'PUBLIC',
        'security': [],
        'parameters': [
          { name: 'type', in: 'query', required: false, schema: { type: 'string', enum: ['VIDEO', 'MUSIC'] } }
        ],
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
                      properties: { totalElements: { type: 'integer' } }
                    }
                  }
                }
              }
            }
          }
        }
      }
    },
    '/api/v1/commerce/merchant/orders/{orderId}/ship': {
      post: {
        'tags': ['商户入驻与店铺履约'],
        'summary': '登记订单物流单号并确认发货',
        'operationId': 'MerchantOrder_ship',
        'x-domain': 'merchant',
        'x-audience': 'merchant',
        'x-url-access': 'USER',
        'security': [{ bearerAuth: [] }],
        'parameters': [
          { name: 'orderId', in: 'path', required: true, schema: { type: 'string' } }
        ],
        'responses': { 200: { description: 'OK' } }
      }
    }
  }
})

describe('OpenApiReferenceExplorer and DocumentationReader cross-links', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('filters endpoints by domain, method, access level, and keyword, and lazily expands schema details', async () => {
    const wrapper = mount(OpenApiReferenceExplorer, {
      props: {
        catalog: sampleCatalog,
        guides: [{
          id: '1',
          categoryId: '9',
          categoryTitle: '开发者与开放接口',
          slug: 'openapi',
          title: '开放 API 总览与标准契约规范',
          summary: '',
          status: 'PUBLISHED',
          position: 0,
          version: 1,
          updatedAt: '2026-12-15T00:00:00Z'
        }]
      },
      global: { stubs }
    })

    expect(wrapper.findAll('[data-testid="openapi-endpoint-card"]')).toHaveLength(2)
    expect(wrapper.get('[data-testid="openapi-download-json"]').attributes('href')).toBe('/api/v1/openapi.json')
    expect(wrapper.find('[data-testid="openapi-endpoint-detail"]').exists()).toBe(false)

    // Lazily expand the first endpoint card to render parameters & unwrapped response fields.
    await wrapper.get('[data-testid="openapi-endpoint-card"] button').trigger('click')
    expect(wrapper.get('[data-testid="openapi-endpoint-detail"]').text()).toContain('totalElements')
    expect(wrapper.get('[data-testid="openapi-endpoint-detail"]').text()).toContain('VIDEO | MUSIC')

    // Filter by MERCHANT access level.
    await wrapper.get('[data-testid="openapi-filter-access-MERCHANT"]').trigger('click')
    expect(wrapper.findAll('[data-testid="openapi-endpoint-card"]')).toHaveLength(1)
    expect(wrapper.text()).toContain('/api/v1/commerce/merchant/orders/{orderId}/ship')

    // Mobile domain bottom sheet opens, selects a domain, and closes automatically.
    await wrapper.get('[data-testid="openapi-mobile-domain-trigger"]').trigger('click')
    const domainSheet = document.body.querySelector('[data-testid="openapi-mobile-domain-sheet"]')
    expect(domainSheet).not.toBeNull()
    const contentDomainButton = [...(domainSheet?.querySelectorAll('button') ?? [])]
      .find(btn => btn.textContent?.includes('内容作品与创作'))
    expect(contentDomainButton).toBeDefined()
    contentDomainButton?.click()
    await wrapper.vm.$nextTick()
    expect(document.body.querySelector('[data-testid="openapi-mobile-domain-sheet"]')).toBeNull()

    // Search a non-existent keyword and reset filters.
    await wrapper.get('[data-testid="openapi-search-input"]').setValue('nonexistent-route')
    expect(wrapper.findAll('[data-testid="openapi-endpoint-card"]')).toHaveLength(0)
    await wrapper.get('.ui-empty-state button').trigger('click')
    expect(wrapper.findAll('[data-testid="openapi-endpoint-card"]')).toHaveLength(2)
    wrapper.unmount()
  })

  it('exposes the Open API Reference sidebar link only inside developer guides and drives mobile navigation and TOC sheets', async () => {
    const devDoc = {
      id: '1',
      categoryId: '9',
      categoryTitle: '开发者与开放接口',
      slug: 'openapi',
      title: '开放 API 总览',
      summary: '',
      bodyHtml: '<h2>一、开放范围</h2><p>正文</p><h3>1.1 保护禁区</h3><p>细则</p>',
      status: 'PUBLISHED' as const,
      position: 0,
      version: 1,
      updatedAt: '2026-12-15T00:00:00Z',
      publishedAt: '2026-12-15T00:00:00Z'
    }
    const siblingDoc = {
      ...devDoc,
      id: '2',
      slug: 'oauth',
      title: 'OAuth 2.0 认证指南'
    }
    const devWrapper = mount(DocumentationReader, {
      attachTo: document.body,
      props: { document: devDoc, related: [devDoc, siblingDoc] },
      global: { stubs }
    })
    await devWrapper.vm.$nextTick()
    await devWrapper.vm.$nextTick()

    expect(devWrapper.get('[data-testid="documentation-sidebar-api-reference"]').attributes('href')).toBe('/docs/reference')

    // Mobile category switcher sheet highlights current document and lists sibling + API reference links.
    await devWrapper.get('[data-testid="documentation-mobile-nav-trigger"]').trigger('click')
    const navSheet = document.body.querySelector('[data-testid="documentation-mobile-nav-sheet"]')
    expect(navSheet).not.toBeNull()
    expect(navSheet?.querySelector('[aria-current="page"]')?.textContent).toContain('开放 API 总览')
    expect(navSheet?.textContent).toContain('OAuth 2.0 认证指南')
    expect(navSheet?.textContent).toContain('开放接口规范目录')

    // Mobile TOC sheet lists hierarchical headings and auto-closes while updating active section on selection.
    await devWrapper.get('[data-testid="documentation-mobile-toc-trigger"]').trigger('click')
    const tocSheet = document.body.querySelector('[data-testid="documentation-mobile-toc-sheet"]')
    expect(tocSheet).not.toBeNull()
    const subHeadingLink = [...(tocSheet?.querySelectorAll('a') ?? [])]
      .find(anchor => anchor.textContent?.includes('1.1 保护禁区'))
    expect(subHeadingLink).toBeDefined()
    subHeadingLink?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    await devWrapper.vm.$nextTick()
    expect(document.body.querySelector('[data-testid="documentation-mobile-toc-sheet"]')).toBeNull()
    expect(devWrapper.get('[data-testid="documentation-mobile-toc-trigger"]').text()).toContain('1.1 保护禁区')
    devWrapper.unmount()

    const normalDoc = { ...devDoc, slug: 'about', categoryTitle: '关于我们' }
    const normalWrapper = mount(DocumentationReader, {
      props: { document: normalDoc, related: [normalDoc] },
      global: { stubs }
    })
    expect(normalWrapper.find('[data-testid="documentation-sidebar-api-reference"]').exists()).toBe(false)
    normalWrapper.unmount()
  })
})
