import { flushPromises, mount } from '@vue/test-utils'
import { Suspense, defineComponent, h, ref, watch } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { navigateTo, resetNuxtImportMocks, setMockRoute } from '#imports'
import type { DocumentDetail, DocumentSummary } from '../../../app/features/content/model/documentation'
import { ApiError, type SpringPage } from '../../../app/services/http'

const api = vi.hoisted(() => ({
  fetchDocument: vi.fn(),
  fetchDocuments: vi.fn(),
  resolveDocumentRoute: vi.fn()
}))

vi.mock('../../../app/features/content/api/documentation', () => api)

vi.mock('#imports', async (original) => {
  const imports = await original<typeof import('#imports')>()
  return {
    ...imports,
    useAsyncData: <T>(
      key: string | { value: string } | (() => string),
      fetcher: (nuxtApp: ReturnType<typeof imports.useNuxtApp>, context: { signal: AbortSignal }) => Promise<T>,
      options: { default?: () => T, lazy?: boolean, immediate?: boolean, watch?: unknown[] } = {}
    ) => {
      const data = ref<T>(options.default ? options.default() : (undefined as unknown as T))
      const status = ref<'idle' | 'pending' | 'success' | 'error'>('idle')
      const pending = ref(false)
      const error = ref<unknown>(undefined)
      let controller: AbortController | undefined

      async function execute() {
        controller?.abort()
        controller = new AbortController()
        const signal = controller.signal
        status.value = 'pending'
        pending.value = true
        error.value = undefined
        try {
          const result = await fetcher(imports.useNuxtApp(), { signal })
          if (signal.aborted) return
          data.value = result
          status.value = 'success'
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return
          error.value = err
          status.value = 'error'
        } finally {
          if (controller?.signal === signal) {
            pending.value = false
          }
        }
      }

      const initialPromise = options.immediate !== false ? execute() : Promise.resolve()

      if (options.watch?.length) {
        watch(options.watch as Parameters<typeof watch>[0], () => {
          void execute()
        })
      }

      const result = {
        data,
        status,
        pending,
        error,
        refresh: () => execute(),
        execute: () => execute(),
        clear: () => {
          controller?.abort()
          data.value = options.default ? options.default() : (undefined as unknown as T)
          status.value = 'idle'
          pending.value = false
          error.value = undefined
        }
      }

      const promise = (options.lazy ? Promise.resolve() : initialPromise).then(() => result)
      return Object.assign(promise, result)
    }
  }
})

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function makeDoc(overrides: Partial<DocumentDetail> = {}): DocumentDetail {
  return {
    id: 'doc-1',
    categoryId: 'cat-1',
    categoryTitle: 'Getting Started',
    slug: 'intro',
    title: 'Introduction Guide',
    summary: 'Quick overview of the platform.',
    status: 'PUBLISHED',
    position: 1,
    version: 1,
    updatedAt: '2026-07-19T00:00:00Z',
    bodyHtml: '<h2>Overview</h2><p>Welcome to the docs.</p>',
    publishedAt: '2026-07-19T00:00:00Z',
    ...overrides
  }
}

function makeSummary(overrides: Partial<DocumentSummary> = {}): DocumentSummary {
  return {
    id: 'doc-2',
    categoryId: 'cat-1',
    categoryTitle: 'Getting Started',
    slug: 'installation',
    title: 'Installation',
    summary: 'How to install.',
    status: 'PUBLISHED',
    position: 2,
    version: 1,
    updatedAt: '2026-07-19T00:00:00Z',
    ...overrides
  }
}

function makePage(content: DocumentSummary[]): SpringPage<DocumentSummary> {
  return {
    content,
    totalElements: content.length,
    totalPages: 1,
    number: 0,
    size: 100,
    first: true,
    last: true,
    empty: content.length === 0
  }
}

async function mountDocsSlugPage() {
  const { default: DocsSlugPage } = await import('../../../app/pages/docs/[slug].vue')
  const Host = defineComponent({
    setup() {
      return () => h(Suspense, null, { default: () => h(DocsSlugPage) })
    }
  })
  return mount(Host, {
    global: {
      stubs: {
        UIcon: { props: ['name'], template: '<span :name="name" />' },
        NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
        RichTextContent: { props: ['html'], template: '<div data-testid="rich-text-stub">{{ html }}</div>' },
        DocumentationMobileSheet: { template: '<div data-testid="mobile-sheet-stub"><slot /></div>' }
      }
    }
  })
}

describe('app/pages/docs/[slug].vue', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    setMockRoute({ params: { slug: 'intro' }, path: '/docs/intro' })
    api.fetchDocument.mockReset()
    api.fetchDocuments.mockReset()
    api.resolveDocumentRoute.mockReset()
  })

  it('renders DocumentationReader immediately when fetchDocument resolves while fetchDocuments is still pending, then populates related links once resolved', async () => {
    const docRequest = deferred<DocumentDetail>()
    const relatedRequest = deferred<SpringPage<DocumentSummary>>()
    api.fetchDocument.mockReturnValue(docRequest.promise)
    api.fetchDocuments.mockReturnValue(relatedRequest.promise)

    const wrapper = await mountDocsSlugPage()
    await flushPromises()

    // While primary fetch is in flight, skeleton is shown and reader is not mounted.
    expect(wrapper.find('[data-testid="documentation-reader"]').exists()).toBe(false)
    expect(api.fetchDocument).toHaveBeenCalledWith('intro', expect.any(Object))
    expect(api.fetchDocuments).not.toHaveBeenCalled()

    // Resolve primary document while related documents request stays pending.
    const doc = makeDoc()
    docRequest.resolve(doc)
    await flushPromises()

    expect(wrapper.find('[data-testid="documentation-reader"]').exists()).toBe(true)
    expect(wrapper.get('h1').text()).toBe('Introduction Guide')
    expect(api.fetchDocuments).toHaveBeenCalledWith({ categoryId: 'cat-1', size: 100 }, expect.any(Object))

    // Sidebar has not received sibling links yet while fetchDocuments is pending.
    expect(wrapper.find('.documentation-sidebar a[href="/docs/installation"]').exists()).toBe(false)

    // Resolve secondary related documents request and verify sidebar & pagination populate.
    relatedRequest.resolve(makePage([doc, makeSummary()]))
    await flushPromises()

    const siblingLink = wrapper.find('.documentation-sidebar a[href="/docs/installation"]')
    expect(siblingLink.exists()).toBe(true)
    expect(siblingLink.text()).toBe('Installation')
  })

  it('keeps DocumentationReader rendered with empty related list when fetchDocuments fails', async () => {
    api.fetchDocument.mockResolvedValue(makeDoc())
    api.fetchDocuments.mockRejectedValue(new Error('network timeout'))

    const wrapper = await mountDocsSlugPage()
    await flushPromises()

    expect(wrapper.find('[data-testid="documentation-reader"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="documentation-load-error"]').exists()).toBe(false)
    expect(wrapper.get('h1').text()).toBe('Introduction Guide')
    expect(wrapper.find('.documentation-sidebar a[href="/docs/installation"]').exists()).toBe(false)
  })

  it('preserves 404 alias redirect without triggering related documents fetch', async () => {
    api.fetchDocument.mockRejectedValue(new ApiError(404, 'Not Found'))
    api.resolveDocumentRoute.mockResolvedValue('/docs/getting-started')

    await mountDocsSlugPage()
    await flushPromises()

    expect(api.resolveDocumentRoute).toHaveBeenCalledWith('/docs/intro', expect.any(Object))
    expect(navigateTo).toHaveBeenCalledWith('/docs/getting-started', { redirectCode: 301, replace: true })
    expect(api.fetchDocuments).not.toHaveBeenCalled()
  })
})
