/**
 * 一条公开评价与它的晒图。
 *
 * 钉住：没有作者就显示「匿名买家」（服务端对匿名评价根本不下发作者）、
 * 只打分没写字时有明确说法、商家回复跟在评价下面、
 * 晒图点开能前后翻、坏图从缩略图条里剔掉、不安全的地址不渲染。
 */
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import EvaluationItem from '../../../app/components/commerce/EvaluationItem.vue'
import type { PublicEvaluation } from '../../../app/features/commerce/model/evaluation'

function evaluation(overrides: Partial<PublicEvaluation> = {}): PublicEvaluation {
  return {
    id: '9001',
    productId: '113',
    productTitle: '亚克力立牌',
    score: 1,
    sentiment: 'NEGATIVE',
    content: '和图片不一样',
    imageUrls: [],
    anonymous: false,
    systemDefault: false,
    author: { userId: '7', displayName: '夜流', avatar: 'https://cdn.example.com/avatar.png' },
    skuName: '标准款',
    createdAt: '2026-09-20T08:00:00Z',
    reply: null,
    ...overrides
  }
}

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' }, Teleport: true } }

describe('EvaluationItem', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('shows the author, the score, the purchased variant and the text', () => {
    const wrapper = mount(EvaluationItem, { props: { evaluation: evaluation() }, global })

    expect(wrapper.get('[data-testid="evaluation-author"]').text()).toBe('夜流')
    expect(wrapper.get('[data-testid="evaluation-stars"]').attributes('aria-label')).toBe('1 星，非常差')
    expect(wrapper.text()).toContain('规格：标准款')
    expect(wrapper.get('[data-testid="evaluation-content"]').text()).toBe('和图片不一样')
    // 商品页上不标商品名：整页都是同一件
    expect(wrapper.find('[data-testid="evaluation-product"]').exists()).toBe(false)
  })

  it('renders a missing author as an anonymous buyer without any avatar', () => {
    const wrapper = mount(EvaluationItem, {
      props: { evaluation: evaluation({ anonymous: true, author: null }) },
      global
    })

    expect(wrapper.get('[data-testid="evaluation-author"]').text()).toBe('匿名买家')
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.find('[data-icon="i-lucide-venetian-mask"]').exists()).toBe(true)
  })

  it('says so when the buyer only rated, and shows the product and the seller reply for the merchant', () => {
    const wrapper = mount(EvaluationItem, {
      props: {
        evaluation: evaluation({ content: null, reply: { content: '已为你补发', repliedAt: '2026-09-21T08:00:00Z' } }),
        showProduct: true
      },
      global
    })

    expect(wrapper.find('[data-testid="evaluation-content"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('该买家只打了分，没有写评价')
    expect(wrapper.get('[data-testid="evaluation-product"]').text()).toBe('亚克力立牌')
    expect(wrapper.get('[data-testid="evaluation-reply"]').text()).toBe('商家回复：已为你补发')
  })

  it('presents a system default as the system speaking, not as a buyer who wrote nothing', () => {
    const wrapper = mount(EvaluationItem, {
      props: { evaluation: evaluation({ systemDefault: true, author: null, score: 5, sentiment: 'POSITIVE', content: null, skuName: null }) },
      global
    })

    // 署名处不是"匿名买家"：买家并没有选择匿名，是根本没有评价
    expect(wrapper.get('[data-testid="evaluation-author"]').text()).toBe('系统默认好评')
    expect(wrapper.get('[data-testid="evaluation-no-text"]').text()).toBe('买家未在评价期内作出评价，系统默认给出好评。')
    expect(wrapper.find('[data-icon="i-lucide-badge-check"]').exists()).toBe(true)
  })

  it('opens the photos in the unified ImageLightbox and pages both ways', async () => {
    const wrapper = mount(EvaluationItem, {
      props: {
        evaluation: evaluation({
          imageUrls: ['https://cdn.example.com/a.png', 'https://cdn.example.com/b.png', 'javascript:alert(1)']
        })
      },
      global
    })

    // 不安全的地址直接不画
    expect(wrapper.findAll('[data-testid^="evaluation-photo-"]').filter(node => node.element.tagName === 'BUTTON')).toHaveLength(2)

    await wrapper.get('[data-testid="evaluation-photo-1"]').trigger('click')
    await vi.dynamicImportSettled()
    await nextTick()
    const viewer = wrapper.get('[data-testid="evaluation-photo-viewer"]')
    expect(viewer.element.tagName).toBe('DIALOG')
    expect(viewer.get('.image-lightbox__image').attributes('src')).toBe('https://cdn.example.com/b.png')

    await viewer.get('button.image-lightbox__step.next').trigger('click')
    expect(viewer.get('.image-lightbox__image').attributes('src')).toBe('https://cdn.example.com/a.png')

    await viewer.get('button.image-lightbox__step.previous').trigger('click')
    expect(viewer.get('.image-lightbox__image').attributes('src')).toBe('https://cdn.example.com/b.png')
  })

  it('pages with arrow keys and restores focus to the trigger thumbnail on close', async () => {
    const wrapper = mount(EvaluationItem, {
      props: { evaluation: evaluation({ imageUrls: ['https://cdn.example.com/a.png', 'https://cdn.example.com/b.png'] }) },
      global,
      attachTo: document.body
    })
    try {
      const thumbnail = wrapper.get('[data-testid="evaluation-photo-0"]')
      await thumbnail.trigger('click')
      await vi.dynamicImportSettled()
      await nextTick()
      const viewer = wrapper.get('[data-testid="evaluation-photo-viewer"]')
      expect(viewer.get('.image-lightbox__image').attributes('src')).toBe('https://cdn.example.com/a.png')

      await viewer.trigger('keydown', { key: 'ArrowRight' })
      expect(viewer.get('.image-lightbox__image').attributes('src')).toBe('https://cdn.example.com/b.png')

      await viewer.trigger('cancel')
      expect(wrapper.find('[data-testid="evaluation-photo-viewer"]').exists()).toBe(false)
      expect(document.activeElement).toBe(thumbnail.element)
    } finally {
      wrapper.unmount()
    }
  })

  it('drops a photo that fails to load from the strip', async () => {
    const wrapper = mount(EvaluationItem, {
      props: { evaluation: evaluation({ imageUrls: ['https://cdn.example.com/dead.png', 'https://cdn.example.com/ok.png'] }) },
      global
    })

    await wrapper.get('[data-testid="evaluation-photo-0"] img').trigger('error')

    const thumbnails = wrapper.findAll('[data-testid="evaluation-photos"] button img')
    expect(thumbnails.map(img => img.attributes('src'))).toEqual(['https://cdn.example.com/ok.png'])
  })
})
