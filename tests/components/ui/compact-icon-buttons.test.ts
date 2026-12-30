import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import CommentPanel from '../../../app/components/content/detail/CommentPanel.vue'
import CommonFieldsForm from '../../../app/components/content/editor/CommonFieldsForm.vue'
import MediaAssetLibraryDialog from '../../../app/components/content/editor/MediaAssetLibraryDialog.vue'
import OrderDetailDialog from '../../../app/components/commerce/OrderDetailDialog.vue'
import OrderLineEvaluationDialog from '../../../app/components/commerce/OrderLineEvaluationDialog.vue'
import ForumTopicEditor from '../../../app/components/forum/ForumTopicEditor.vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'
import type { Order, OrderLine } from '../../../app/features/commerce/model/order'

const mocks = vi.hoisted(() => ({
  upload: vi.fn<(file: File) => Promise<string>>(),
  catalogReload: vi.fn<() => Promise<void>>(),
  catalogReset: vi.fn<() => void>(),
  catalogLoadMore: vi.fn<() => Promise<void>>(),
  fetchOrderDetail: vi.fn<(orderId: string) => Promise<{ order: Order, events: never[] }>>(),
  fetchMyOrderEvaluations: vi.fn<() => Promise<never[]>>(),
  fetchOrderAfterSales: vi.fn<() => Promise<never[]>>(),
  feedbackSuccess: vi.fn<(message: string) => void>(),
  feedbackError: vi.fn<(message: string) => void>(),
  feedbackWarning: vi.fn<(message: string) => void>(),
  feedbackInfo: vi.fn<(message: string) => void>()
}))

vi.mock('../../../app/composables/ui/useFileUpload', () => ({
  useFileUpload: () => ({ uploading: ref(false), accept: ref('.png'), upload: mocks.upload })
}))

vi.mock('../../../app/composables/ui/useFeedback', () => ({
  useFeedback: () => ({
    success: mocks.feedbackSuccess,
    error: mocks.feedbackError,
    warning: mocks.feedbackWarning,
    info: mocks.feedbackInfo
  })
}))

vi.mock('../../../app/composables/media/useMediaAssetCatalog', () => ({
  useMediaAssetCatalog: () => ({
    items: ref([]),
    nextCursor: ref<string | undefined>(undefined),
    pending: ref(false),
    error: ref(null),
    initialized: ref(true),
    hasMore: computed(() => false),
    loadMore: mocks.catalogLoadMore,
    reload: mocks.catalogReload,
    reset: mocks.catalogReset
  })
}))

vi.mock('../../../app/composables/forum/useForumBoards', () => ({
  useForumBoards: () => ({
    boards: ref([{ slug: 'general', name: 'General' }]),
    load: async () => {}
  })
}))

vi.mock('../../../app/composables/system/useUploadPolicy', () => ({
  useUploadPolicy: () => ({ hint: () => '' })
}))

vi.mock('../../../app/features/commerce/api/order', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../app/features/commerce/api/order')>()
  return {
    ...original,
    fetchOrderDetail: mocks.fetchOrderDetail
  }
})

vi.mock('../../../app/features/commerce/api/productEvaluation', () => ({
  fetchMyOrderEvaluations: mocks.fetchMyOrderEvaluations,
  submitEvaluation: vi.fn()
}))

vi.mock('../../../app/features/commerce/api/afterSale', () => ({
  fetchOrderAfterSales: mocks.fetchOrderAfterSales
}))

const iconStub = { props: ['name'], template: '<span :data-icon="name" />' }

function sampleLine(): OrderLine {
  return {
    id: '1001',
    productId: '31',
    skuId: '21',
    productTitle: '亚克力立牌',
    skuName: '标准款',
    unitPriceAmount: '35.00',
    unitPricePoints: null,
    quantity: 1,
    lineTotalAmount: '35.00',
    lineTotalPoints: 0
  }
}

function sampleOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'ord-1',
    orderNo: 'EU202612300001',
    buyerUserId: 'u1',
    merchantId: 'shop-1',
    merchantName: '测试小店',
    merchantAvatarUrl: null,
    status: 'PAID',
    paymentMethod: 'BALANCE',
    totalAmount: '35.00',
    totalPoints: 0,
    shippingAmount: '0.00',
    shippingPoints: 0,
    discountAmount: '0.00',
    paidAt: '2026-12-30T08:01:00Z',
    cancelledAt: null,
    cancelReason: null,
    createdAt: '2026-12-30T08:00:00Z',
    lines: [sampleLine()],
    shipment: null,
    ...overrides
  }
}

describe('compact IconButton WCAG 2.2 SC 2.5.8 migrations', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    const session = useAuthSession() as unknown as {
      authToken: { value: string | null }
      currentUser: { value: unknown }
    }
    session.authToken.value = 'test-token'
    session.currentUser.value = { id: 'u1', nickname: 'Tester', username: 'tester' }
    mocks.upload.mockReset()
    mocks.catalogReload.mockReset()
    mocks.catalogReset.mockReset()
    mocks.fetchOrderDetail.mockReset()
    mocks.fetchMyOrderEvaluations.mockReset().mockResolvedValue([])
    mocks.fetchOrderAfterSales.mockReset().mockResolvedValue([])
  })

  it('defines Technique C42 24x24px minimum target rules and overlay variant in ui-primitives.css', () => {
    const css = readFileSync(resolve(process.cwd(), 'app/assets/css/ui-primitives.css'), 'utf8')
    expect(css).toContain('.ui-icon-button--compact')
    expect(css).toContain('min-width: 1.5rem;')
    expect(css).toContain('min-height: 1.5rem;')
    expect(css).toContain('.ui-icon-button--overlay')
  })

  it('migrates CommentPanel attachment remove button to compact overlay IconButton with pt-2 separation', async () => {
    mocks.upload.mockResolvedValue('/api/uploads/2026/12/cat.png')
    const wrapper = mount(CommentPanel, {
      props: { comments: [], multiline: true },
      global: {
        stubs: {
          UIcon: iconStub,
          NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
          MentionPicker: true,
          SmileyPicker: true
        }
      }
    })

    const fileInput = wrapper.get('input[type="file"]')
    Object.defineProperty(fileInput.element, 'files', {
      value: [new File(['img'], 'cat.png', { type: 'image/png' })],
      configurable: true
    })
    await fileInput.trigger('change')
    await flushPromises()

    const list = wrapper.get('[data-testid="comment-attachments"]')
    expect(list.classes()).toContain('pt-2')

    const removeBtn = wrapper.get('[data-testid="comment-attachment-remove"]')
    expect(removeBtn.element.tagName).toBe('BUTTON')
    expect(removeBtn.classes()).toContain('ui-icon-button')
    expect(removeBtn.classes()).toContain('ui-icon-button--compact')
    expect(removeBtn.classes()).toContain('ui-icon-button--overlay')
    expect(removeBtn.attributes('aria-label')).toBeTruthy()
    expect(removeBtn.find('md-ripple').exists()).toBe(false)

    await removeBtn.trigger('click')
    expect(wrapper.find('[data-testid="comment-attachments"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('migrates MediaAssetLibraryDialog search clear button to compact standard IconButton', async () => {
    const wrapper = mount(MediaAssetLibraryDialog, {
      props: { open: true, kind: 'IMAGE' },
      global: {
        stubs: {
          UIcon: iconStub,
          Teleport: true
        }
      }
    })

    const search = wrapper.get('[data-testid="media-library-search"]')
    await search.setValue('cover')

    const clearBtn = wrapper.get('[data-testid="media-library-search-clear"]')
    expect(clearBtn.element.tagName).toBe('BUTTON')
    expect(clearBtn.classes()).toContain('ui-icon-button')
    expect(clearBtn.classes()).toContain('ui-icon-button--compact')
    expect(clearBtn.classes()).toContain('ui-icon-button--standard')
    expect(clearBtn.attributes('aria-label')).toBeTruthy()

    await clearBtn.trigger('click')
    expect((search.element as HTMLInputElement).value).toBe('')
    expect(wrapper.find('[data-testid="media-library-search-clear"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('migrates both OrderDetailDialog copy-order-number buttons to compact standard IconButton', async () => {
    for (const shippingAmount of ['0.00', '12.00']) {
      mocks.fetchOrderDetail.mockResolvedValueOnce({ order: sampleOrder({ shippingAmount }), events: [] })
      const wrapper = mount(OrderDetailDialog, {
        props: { open: true, orderId: 'ord-1' },
        global: {
          stubs: {
            UIcon: iconStub,
            NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
            Teleport: true,
            OrderTimeline: true,
            OrderItems: true,
            OrderAmountSummary: true,
            OrderPrice: { template: '<span />' },
            OrderLineEvaluation: true,
            OrderLineEvaluationDialog: true,
            OrderAfterSaleDialog: true,
            OrderAfterSaleList: true,
            ConfirmDialog: true
          }
        }
      })
      await flushPromises()

      const copyBtn = wrapper.get('[data-testid="order-detail-copy"]')
      expect(copyBtn.element.tagName).toBe('BUTTON')
      expect(copyBtn.classes()).toContain('ui-icon-button')
      expect(copyBtn.classes()).toContain('ui-icon-button--compact')
      expect(copyBtn.classes()).toContain('ui-icon-button--standard')
      expect(copyBtn.attributes('aria-label')).toBeTruthy()
      expect(copyBtn.get('[data-icon="i-lucide-copy"]').classes()).toContain('size-3.5')
      wrapper.unmount()
    }
  })

  it('migrates OrderLineEvaluationDialog photo remove button to compact overlay IconButton', async () => {
    mocks.upload.mockResolvedValue('/api/uploads/2026/12/photo.png')
    for (const embedded of [true, false]) {
      const wrapper = mount(OrderLineEvaluationDialog, {
        props: { orderId: 'ord-1', line: sampleLine(), embedded },
        global: { stubs: { UIcon: iconStub, Teleport: true } }
      })

      const fileInput = wrapper.get('[data-testid="order-evaluation-file"]')
      Object.defineProperty(fileInput.element, 'files', {
        value: [new File(['img'], 'photo.png', { type: 'image/png' })],
        configurable: true
      })
      await fileInput.trigger('change')
      await flushPromises()

      const removeBtn = wrapper.get('[data-testid="order-evaluation-photo-remove-0"]')
      expect(removeBtn.element.tagName).toBe('BUTTON')
      expect(removeBtn.classes()).toContain('ui-icon-button')
      expect(removeBtn.classes()).toContain('ui-icon-button--compact')
      expect(removeBtn.classes()).toContain('ui-icon-button--overlay')
      expect(removeBtn.attributes('aria-label')).toBeTruthy()
      expect(removeBtn.find('md-ripple').exists()).toBe(false)

      await removeBtn.trigger('click')
      expect(wrapper.find('[data-testid="order-evaluation-photo-0"]').exists()).toBe(false)
      wrapper.unmount()
    }
  })

  it('migrates CommonFieldsForm tag remove button to compact standard IconButton inside adjusted chip padding', async () => {
    const wrapper = mount(CommonFieldsForm, {
      props: {
        type: 'LITERATURE',
        title: 'Title',
        summary: '',
        bodyHtml: '',
        coverAssetId: '',
        tags: ['vue', 'a11y'],
        taxonomyTermIds: [],
        rating: 'GENERAL',
        visibility: 'PUBLIC',
        issues: []
      },
      global: {
        stubs: {
          UIcon: iconStub,
          ClientOnly: { template: '<slot />' },
          ContentRichTextEditor: true,
          MediaAssetField: true,
          TaxonomyPicker: true,
          UMdSelect: true
        }
      }
    })

    const chips = wrapper.get('[data-testid="content-tags"]').findAll(':scope > span')
    expect(chips).toHaveLength(2)
    expect(chips[0]!.classes()).toContain('pl-3')
    expect(chips[0]!.classes()).toContain('pr-1')

    const removeBtn = chips[0]!.get('button')
    expect(removeBtn.classes()).toContain('ui-icon-button')
    expect(removeBtn.classes()).toContain('ui-icon-button--compact')
    expect(removeBtn.classes()).toContain('ui-icon-button--standard')
    expect(removeBtn.attributes('aria-label')).toContain('vue')

    await removeBtn.trigger('click')
    expect(wrapper.emitted('update:tags')).toEqual([[['a11y']]])
    wrapper.unmount()
  })

  it('migrates ForumTopicEditor tag remove button to compact standard IconButton inside adjusted chip padding', async () => {
    const wrapper = mount(ForumTopicEditor, {
      global: {
        stubs: {
          UIcon: iconStub,
          UMdSelect: true,
          ForumSubjectPicker: true,
          ClientOnly: { template: '<slot />' },
          ContentRichTextEditor: true
        }
      }
    })

    const input = wrapper.get('[data-testid="editor-tag-input"]')
    await input.setValue('accessibility')
    await input.trigger('keydown.enter')

    const removeBtn = wrapper.get('.forum-field-tags button.ui-icon-button--compact')
    expect(removeBtn.classes()).toContain('ui-icon-button')
    expect(removeBtn.classes()).toContain('ui-icon-button--standard')
    expect(removeBtn.attributes('aria-label')).toContain('accessibility')

    const chip = removeBtn.element.parentElement!
    expect(chip.classList.contains('pl-3')).toBe(true)
    expect(chip.classList.contains('pr-1')).toBe(true)

    await removeBtn.trigger('click')
    expect(wrapper.find('.forum-field-tags button.ui-icon-button--compact').exists()).toBe(false)
    wrapper.unmount()
  })
})
