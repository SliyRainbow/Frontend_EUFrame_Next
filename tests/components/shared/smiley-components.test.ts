import { afterEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { useI18n } from '#imports'
import SmileyText from '../../../app/components/shared/SmileyText.vue'
import SmileyPicker from '../../../app/components/shared/SmileyPicker.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

describe('SmileyText', () => {
  it('renders whitelisted legacy codes as inline images and keeps text', () => {
    const wrapper = mount(SmileyText, {
      global,
      props: { text: '有迪士尼那味了[g=经典/qiang.gif]完' }
    })
    const image = wrapper.get('img')
    expect(image.attributes('src')).toBe('/smilies/%E7%BB%8F%E5%85%B8/qiang.gif')
    expect(image.attributes('alt')).toBe('[g=经典/qiang.gif]')
    expect(wrapper.text()).toContain('有迪士尼那味了')
    expect(wrapper.text()).toContain('完')
  })

  it('leaves unknown codes as plain text without creating images', () => {
    const wrapper = mount(SmileyText, {
      global,
      props: { text: '[g=经典/not-exists.gif]' }
    })
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toBe('[g=经典/not-exists.gif]')
  })
})

describe('SmileyPicker', () => {
  it('opens the panel and emits the short code of the picked smiley', async () => {
    const wrapper = mount(SmileyPicker, { global })
    expect(wrapper.find('[data-testid="smiley-picker-panel"]').exists()).toBe(false)

    await wrapper.get('[data-testid="smiley-picker-toggle"]').trigger('click')
    const panel = wrapper.get('[data-testid="smiley-picker-panel"]')
    expect(panel.findAll('img').length).toBeGreaterThan(0)

    const first = panel.get('img')
    await first.element.closest('button')!.dispatchEvent(new MouseEvent('click'))
    const emitted = wrapper.emitted('select')
    expect(emitted?.[0]?.[0]).toMatch(/^\[g=[^/]+\/[^\]]+\]$/)
  })

  it('displays localized category labels in en-US while still emitting raw legacy shortcodes', async () => {
    const i18n = useI18n()
    i18n.locale.value = 'en-US'
    try {
      const wrapper = mount(SmileyPicker, { global })
      await wrapper.get('[data-testid="smiley-picker-toggle"]').trigger('click')

      const classicTab = wrapper.get('[data-testid="smiley-category-经典"]')
      const ponyTab = wrapper.get('[data-testid="smiley-category-小马"]')
      expect(classicTab.text()).toBe('Classic')
      expect(ponyTab.text()).toBe('Pony')

      await ponyTab.trigger('click')
      const firstImg = wrapper.get('[data-testid="smiley-picker-panel"] img')
      expect(firstImg.attributes('src')).toContain('/smilies/%E5%B0%8F%E9%A9%AC/')
      await firstImg.element.closest('button')!.dispatchEvent(new MouseEvent('click'))
      expect(wrapper.emitted('select')?.[0]?.[0]).toMatch(/^\[g=小马\/[^\]]+\]$/)
    } finally {
      i18n.locale.value = 'zh-CN'
    }
  })
})

afterEach(() => {
  useI18n().locale.value = 'zh-CN'
})
