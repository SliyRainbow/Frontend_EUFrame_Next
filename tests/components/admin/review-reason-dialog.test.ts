/**
 * 驳回、下架退回、删除共用的原因弹窗：每种处置给出各自的原因分类；给作者的原因必填；
 * 驳回修订稿时提示线上版本不受影响。
 */
import { mount } from '@vue/test-utils'
import ReviewReasonDialog from '../../../app/components/admin/review/ReviewReasonDialog.vue'
import { MODERATION_REASON_CODES } from '../../../app/features/content/model/review'

// Teleport 打桩后弹窗内容渲染在 wrapper 内
const global = { stubs: { UIcon: { props: ['name'], template: '<span :data-icon="name" />' }, Teleport: true } }

async function typeReason(wrapper: ReturnType<typeof mount>, value: string) {
  const field = wrapper.get('[data-testid="review-reason-text"]')
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

describe('ReviewReasonDialog', () => {
  it('requires a reason and confirms with the first category of the action by default', async () => {
    const wrapper = mount(ReviewReasonDialog, { props: { action: 'delete', subjectTitle: '长篇' }, global })

    expect(wrapper.text()).toContain('删除《长篇》')
    expect(wrapper.findAll('md-select-option').map(option => option.attributes('value'))).toEqual([...MODERATION_REASON_CODES.delete])
    expect(wrapper.get('[data-testid="review-reason-confirm"]').attributes('disabled')).toBeDefined()

    await typeReason(wrapper, '  重复投稿  ')
    await wrapper.get('[data-testid="review-reason-confirm"]').trigger('click')
    expect(wrapper.emitted('confirm')).toEqual([[{ reasonCode: MODERATION_REASON_CODES.delete[0], reason: '重复投稿' }]])
  })

  it('tells the reviewer that rejecting a revision keeps the live version', () => {
    const wrapper = mount(ReviewReasonDialog, { props: { action: 'reject', subjectTitle: '长篇', revision: true }, global })
    expect(wrapper.text()).toContain('线上版本保持不变')
  })

  it('starts over each time it opens', async () => {
    const wrapper = mount(ReviewReasonDialog, { props: { action: 'takeDown' }, global })
    await typeReason(wrapper, '链接失效')
    await wrapper.setProps({ action: null })
    await wrapper.setProps({ action: 'reject' })
    // 弹窗关上时内容已卸载，重新打开是新的输入框：绑定的值回到空
    expect((wrapper.get('[data-testid="review-reason-text"]').element as HTMLTextAreaElement).value).toBe('')
    expect(wrapper.get('[data-testid="review-reason-confirm"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="review-reason-code"]').attributes('value')).toBe(MODERATION_REASON_CODES.reject[0])
  })

  it('updates emitted reasonCode when md-outlined-select fires change', async () => {
    const wrapper = mount(ReviewReasonDialog, { props: { action: 'reject', subjectTitle: '长篇' }, global })
    const select = wrapper.get('[data-testid="review-reason-code"]')
    const secondCode = MODERATION_REASON_CODES.reject[1]!
    Object.defineProperty(select.element, 'value', { configurable: true, value: secondCode })
    await select.trigger('change')
    await typeReason(wrapper, '分类与标签不准确')
    await wrapper.get('[data-testid="review-reason-confirm"]').trigger('click')
    expect(wrapper.emitted('confirm')).toEqual([[{ reasonCode: secondCode, reason: '分类与标签不准确' }]])
  })
})
