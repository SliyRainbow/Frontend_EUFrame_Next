/**
 * 评价星级：只读展示与打分输入共用一个组件。
 *
 * 钉住：实心星的个数就是分数、输入形态是 radiogroup（方向键调分、停在 1–5）、
 * 只读形态点了不会改分——商品页上的星不能被访客"点"成别的分数。
 */
import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import EvaluationStars from '../../../app/components/commerce/EvaluationStars.vue'

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' } } }

function filledCount(wrapper: ReturnType<typeof mount>): number {
  return wrapper.findAll('[data-icon="i-mdi-star"]').length
}

describe('EvaluationStars', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('shows as many filled stars as the score and reads it out as one image', () => {
    const wrapper = mount(EvaluationStars, { props: { score: 3 }, global })

    expect(filledCount(wrapper)).toBe(3)
    expect(wrapper.findAll('[data-icon="i-mdi-star-outline"]')).toHaveLength(2)
    expect(wrapper.get('[data-testid="evaluation-stars"]').attributes('aria-label')).toBe('3 星，一般')
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('lets the buyer pick a score by clicking a star', async () => {
    const wrapper = mount(EvaluationStars, { props: { score: 0, editable: true }, global })

    await wrapper.get('[data-testid="evaluation-star-4"]').trigger('click')

    expect(wrapper.emitted('update:score')).toEqual([[4]])
    // 没打分时第一颗星可 Tab 到，radiogroup 才有入口
    expect(wrapper.get('[data-testid="evaluation-star-1"]').attributes('tabindex')).toBe('0')
  })

  it('moves the score with the arrow keys and clamps it to 1–5', async () => {
    const wrapper = mount(EvaluationStars, { props: { score: 5, editable: true }, global })
    const group = wrapper.get('[data-testid="evaluation-stars-input"]')

    await group.trigger('keydown', { key: 'ArrowRight' })
    await group.trigger('keydown', { key: 'ArrowLeft' })
    await wrapper.setProps({ score: 1 })
    await group.trigger('keydown', { key: 'ArrowDown' })

    expect(wrapper.emitted('update:score')).toEqual([[5], [4], [1]])
    expect(wrapper.get('[data-testid="evaluation-star-1"]').attributes('aria-checked')).toBe('true')
  })
})
