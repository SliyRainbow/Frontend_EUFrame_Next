import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ShopConversationContext from '../../../app/components/commerce/ShopConversationContext.vue'
import type { ShopContact } from '../../../app/features/commerce/model/shop'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function baseContact(overrides: Partial<ShopContact> = {}): ShopContact {
  return {
    shop: { id: '11', displayName: '周边小铺', summary: null, avatarUrl: null },
    userId: '42',
    displayName: '店主',
    avatarUrl: null,
    product: null,
    order: null,
    ...overrides
  }
}

describe('ShopConversationContext', () => {
  it('renders order context card with order number, status, thumbnail, order link, and insert-order action', async () => {
    const wrapper = mount(ShopConversationContext, {
      props: {
        contact: baseContact({
          order: {
            id: '701',
            orderNo: 'EU20261001001',
            status: 'SHIPPED',
            coverUrl: 'https://cdn.example/item.png',
            summaryTitle: '亚克力立牌'
          }
        })
      },
      global
    })

    expect(wrapper.find('[data-testid="shop-order-context"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="shop-order-link"]').attributes('href')).toBe('/account/orders/701')
    expect(wrapper.get('[data-testid="shop-order-no"]').text()).toContain('EU20261001001')
    expect(wrapper.get('[data-testid="shop-order-status"]').text()).toBe('已发货')
    expect(wrapper.get('[data-testid="shop-order-context"] img').attributes('src')).toBe('https://cdn.example/item.png')
    expect(wrapper.text()).toContain('亚克力立牌')

    await wrapper.get('[data-testid="shop-insert-order"]').trigger('click')
    expect(wrapper.emitted('insertOrder')).toHaveLength(1)
  })

  it('renders fallback icon when order thumbnail is missing and keeps product context working', async () => {
    const wrapper = mount(ShopConversationContext, {
      props: {
        contact: baseContact({
          product: { id: '101', title: '限定挂件', coverUrl: null },
          order: {
            id: '702',
            orderNo: 'EU20261001002',
            status: 'PAID',
            coverUrl: null,
            summaryTitle: null
          }
        })
      },
      global
    })

    expect(wrapper.find('[data-testid="shop-insert-product"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="shop-order-context"] [data-icon="i-lucide-receipt-text"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="shop-order-status"]').text()).toBe('待发货')

    await wrapper.get('[data-testid="shop-insert-product"]').trigger('click')
    expect(wrapper.emitted('insertProduct')).toHaveLength(1)
  })
})
