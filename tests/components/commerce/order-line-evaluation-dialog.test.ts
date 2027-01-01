/**
 * 写评价对话框。
 *
 * 钉住：不打分不能提交（不预选五星）、没写字就提交 null 而不是空串、晒图逐张上传且封顶九张、
 * 本地校验失败要自己提示（它不经过全局错误钩子）、误关后重开同一行草稿还在、换一行才清空。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import OrderLineEvaluationDialog from '../../../app/components/commerce/OrderLineEvaluationDialog.vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'
import type { OrderLine } from '../../../app/features/commerce/model/order'

const evaluationApi = vi.hoisted(() => ({ submitEvaluation: vi.fn() }))
vi.mock('../../../app/features/commerce/api/productEvaluation', () => evaluationApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const uploader = vi.hoisted(() => ({ upload: vi.fn() }))
vi.mock('../../../app/composables/ui/useFileUpload', () => ({
  useFileUpload: () => ({ uploading: ref(false), upload: uploader.upload })
}))

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' }, Teleport: true } }

function line(overrides: Partial<OrderLine> = {}): OrderLine {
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
    lineTotalPoints: 0,
    ...overrides
  }
}

async function typeInto(wrapper: ReturnType<typeof mount>, testid: string, value: string) {
  const field = wrapper.get(`[data-testid="${testid}"]`)
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

async function pickFiles(wrapper: ReturnType<typeof mount>, files: File[]) {
  const input = wrapper.get('[data-testid="order-evaluation-file"]')
  Object.defineProperty(input.element, 'files', { value: files, configurable: true })
  await input.trigger('change')
  await flushPromises()
}

function image(name: string): File {
  return new File(['x'], name, { type: 'image/png' })
}

function submitButton(wrapper: ReturnType<typeof mount>) {
  return wrapper.get('[data-testid="order-evaluation-submit"]')
}

describe('OrderLineEvaluationDialog', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    evaluationApi.submitEvaluation.mockReset()
    uploader.upload.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
  })

  it('stays closed without a line and cannot be submitted before a star is picked', async () => {
    const closed = mount(OrderLineEvaluationDialog, { props: { orderId: '42', line: null }, global })
    expect(closed.find('[data-testid="order-evaluation-dialog"]').exists()).toBe(false)

    const wrapper = mount(OrderLineEvaluationDialog, { props: { orderId: '42', line: line() }, global })
    expect(wrapper.text()).toContain('亚克力立牌')
    expect(submitButton(wrapper).attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="order-evaluation-score-name"]').text()).toBe('点星星打分')

    await wrapper.get('[data-testid="evaluation-star-4"]').trigger('click')

    expect(submitButton(wrapper).attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="order-evaluation-score-name"]').text()).toBe('满意')
  })

  it('submits the score, trimmed text, photos and the anonymous choice, then hands the result up', async () => {
    const created = { id: '5', orderLineId: '1001', score: 5 }
    evaluationApi.submitEvaluation.mockResolvedValue(created)
    uploader.upload.mockImplementation(async (file: File) => `/api/uploads/2026/09/${file.name}`)
    const wrapper = mount(OrderLineEvaluationDialog, { props: { orderId: '42', line: line() }, global })

    await wrapper.get('[data-testid="evaluation-star-5"]').trigger('click')
    await typeInto(wrapper, 'order-evaluation-content', '  做工很好  ')
    await pickFiles(wrapper, [image('a.png'), image('b.png')])
    const anonymous = wrapper.get('[data-testid="order-evaluation-anonymous"]')
    ;(anonymous.element as HTMLInputElement).checked = true
    await anonymous.trigger('change')
    await submitButton(wrapper).trigger('click')
    await flushPromises()

    expect(evaluationApi.submitEvaluation).toHaveBeenCalledWith('42', '1001', {
      score: 5,
      content: '做工很好',
      imageUrls: ['/api/uploads/2026/09/a.png', '/api/uploads/2026/09/b.png'],
      anonymous: true
    }, expect.anything())
    expect(wrapper.emitted('submitted')).toEqual([[created]])
    expect(feedback.success).toHaveBeenCalled()
  })

  it('sends null rather than blank text when the buyer only rated', async () => {
    evaluationApi.submitEvaluation.mockResolvedValue({ id: '5', orderLineId: '1001' })
    const wrapper = mount(OrderLineEvaluationDialog, { props: { orderId: '42', line: line() }, global })

    await wrapper.get('[data-testid="evaluation-star-3"]').trigger('click')
    await typeInto(wrapper, 'order-evaluation-content', '   ')
    await submitButton(wrapper).trigger('click')
    await flushPromises()

    expect(evaluationApi.submitEvaluation.mock.calls[0]?.[2]).toMatchObject({ content: null, imageUrls: [], anonymous: false })
  })

  it('caps the photos at nine and says so when more were picked', async () => {
    uploader.upload.mockImplementation(async (file: File) => `https://cdn.example.com/${file.name}`)
    const wrapper = mount(OrderLineEvaluationDialog, { props: { orderId: '42', line: line() }, global })

    await pickFiles(wrapper, Array.from({ length: 11 }, (_, index) => image(`p${index}.png`)))

    expect(uploader.upload).toHaveBeenCalledTimes(9)
    expect(wrapper.findAll('[data-testid^="order-evaluation-photo-remove-"]')).toHaveLength(9)
    expect(wrapper.find('[data-testid="order-evaluation-add-photo"]').exists()).toBe(false)
    expect(feedback.warning).toHaveBeenCalledWith('最多 9 张图片，多选的几张没有上传')

    await wrapper.get('[data-testid="order-evaluation-photo-remove-0"]').trigger('click')
    expect(wrapper.findAll('[data-testid^="order-evaluation-photo-remove-"]')).toHaveLength(8)
    expect(wrapper.find('[data-testid="order-evaluation-add-photo"]').exists()).toBe(true)
  })

  it('reports a local validation failure itself and keeps the other photos', async () => {
    uploader.upload
      .mockRejectedValueOnce(new Error('仅支持 JPG / PNG / WebP / GIF 图片'))
      .mockResolvedValueOnce('https://cdn.example.com/ok.png')
    const wrapper = mount(OrderLineEvaluationDialog, { props: { orderId: '42', line: line() }, global })

    await pickFiles(wrapper, [image('bad.bmp'), image('ok.png')])

    expect(feedback.error).toHaveBeenCalledTimes(1)
    expect(wrapper.findAll('[data-testid^="order-evaluation-photo-remove-"]')).toHaveLength(1)
  })

  it('keeps the draft when the same line is reopened and clears it for another line', async () => {
    const wrapper = mount(OrderLineEvaluationDialog, { props: { orderId: '42', line: line() }, global })
    await wrapper.get('[data-testid="evaluation-star-2"]').trigger('click')
    await typeInto(wrapper, 'order-evaluation-content', '包装破了')

    await wrapper.setProps({ line: null })
    await wrapper.setProps({ line: line() })
    expect((wrapper.get('[data-testid="order-evaluation-content"]').attributes('value'))).toBe('包装破了')
    expect(wrapper.get('[data-testid="order-evaluation-score-name"]').text()).toBe('差')

    await wrapper.setProps({ line: line({ id: '1002', productTitle: '徽章' }) })
    expect(wrapper.get('[data-testid="order-evaluation-content"]').attributes('value')).toBe('')
    expect(submitButton(wrapper).attributes('disabled')).toBeDefined()
  })

  it('keeps the draft when the server refuses the submission', async () => {
    evaluationApi.submitEvaluation.mockRejectedValue(new Error('订单完成后才能评价'))
    const wrapper = mount(OrderLineEvaluationDialog, { props: { orderId: '42', line: line() }, global })
    await wrapper.get('[data-testid="evaluation-star-1"]').trigger('click')
    await typeInto(wrapper, 'order-evaluation-content', '没收到货')

    await submitButton(wrapper).trigger('click')
    await flushPromises()

    expect(wrapper.emitted('submitted')).toBeUndefined()
    // 读 value 属性而不是 HTML 特性：自定义元素上一旦有了 value 属性，Vue 就只更新属性、不回写特性；
    // 草稿若被清空，Vue 会把这个属性改成空串
    expect((wrapper.get('[data-testid="order-evaluation-content"]').element as HTMLInputElement).value).toBe('没收到货')
    expect(submitButton(wrapper).attributes('disabled')).toBeUndefined()
  })

  it.each(['logout', 'order', 'line', 'reopen', 'unmount'])('discards an old evaluation after %s', async (change) => {
    let finish!: (result: unknown) => void
    evaluationApi.submitEvaluation.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
    const wrapper = mount(OrderLineEvaluationDialog, { props: { orderId: '42', line: line() }, global })
    await wrapper.get('[data-testid="evaluation-star-4"]').trigger('click')
    await typeInto(wrapper, 'order-evaluation-content', '旧订单评价')
    await submitButton(wrapper).trigger('click')
    if (change === 'logout') useAuthSession().invalidateSession()
    else if (change === 'order') await wrapper.setProps({ orderId: '43' })
    else if (change === 'line') await wrapper.setProps({ line: line({ id: '1002' }) })
    else if (change === 'reopen') {
      await wrapper.setProps({ line: null })
      await wrapper.setProps({ line: line() })
    } else wrapper.unmount()
    finish({ id: '5', orderLineId: '1001', score: 4 })
    await flushPromises()
    expect(wrapper.emitted('submitted')).toBeUndefined()
    expect(feedback.success).not.toHaveBeenCalled()
    expect(evaluationApi.submitEvaluation.mock.calls[0]![3].signal.aborted).toBe(true)
    if (['logout', 'order', 'line'].includes(change)) expect(submitButton(wrapper).attributes('disabled')).toBeDefined()
    if (change !== 'unmount') wrapper.unmount()
  })

  it('does not add an old photo to another line or continue uploading the old selection', async () => {
    let finishFirst!: (url: string) => void
    let finishSecond!: (url: string) => void
    uploader.upload
      .mockReturnValueOnce(new Promise((resolve) => { finishFirst = resolve }))
      .mockReturnValueOnce(new Promise((resolve) => { finishSecond = resolve }))
    const wrapper = mount(OrderLineEvaluationDialog, { props: { orderId: '42', line: line() }, global })
    await pickFiles(wrapper, [image('old-1.png'), image('old-2.png'), image('never-upload.png')])
    await wrapper.setProps({ line: line({ id: '1002' }) })
    finishFirst('https://cdn.example.com/old-1.png')
    finishSecond('https://cdn.example.com/old-2.png')
    await flushPromises()
    expect(wrapper.findAll('[data-testid^="order-evaluation-photo-remove-"]')).toHaveLength(0)
    expect(uploader.upload).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it('uploads up to 2 photos concurrently, preserves selection order, and keeps partial successes', async () => {
    const resolves: Array<(url: string) => void> = []
    const rejects: Array<(err: Error) => void> = []
    let active = 0
    let peak = 0
    uploader.upload.mockImplementation(() => {
      active += 1
      peak = Math.max(peak, active)
      return new Promise<string>((resolve, reject) => {
        resolves.push((url) => { active -= 1; resolve(url) })
        rejects.push((err) => { active -= 1; reject(err) })
      })
    })
    evaluationApi.submitEvaluation.mockResolvedValue({ id: '9', orderLineId: '1001', score: 5 })
    const wrapper = mount(OrderLineEvaluationDialog, { props: { orderId: '42', line: line() }, global })
    await wrapper.get('[data-testid="evaluation-star-5"]').trigger('click')

    const input = wrapper.get('[data-testid="order-evaluation-file"]')
    Object.defineProperty(input.element, 'files', {
      value: [image('1.png'), image('2.png'), image('bad.png'), image('4.png')],
      configurable: true
    })
    await input.trigger('change')

    expect(uploader.upload).toHaveBeenCalledTimes(2)
    expect(active).toBe(2)

    // Second finishes before first
    resolves[1]!('https://cdn.example.com/2.png')
    await flushPromises()
    expect(uploader.upload).toHaveBeenCalledTimes(3)

    // Third fails, first finishes
    rejects[2]!(new Error('文件损坏'))
    resolves[0]!('https://cdn.example.com/1.png')
    await flushPromises()
    expect(uploader.upload).toHaveBeenCalledTimes(4)

    resolves[3]!('https://cdn.example.com/4.png')
    await flushPromises()

    expect(peak).toBe(2)
    expect(feedback.error).toHaveBeenCalledTimes(1)
    await submitButton(wrapper).trigger('click')
    await flushPromises()
    expect(evaluationApi.submitEvaluation.mock.calls[0]?.[2]).toMatchObject({
      imageUrls: [
        'https://cdn.example.com/1.png',
        'https://cdn.example.com/2.png',
        'https://cdn.example.com/4.png'
      ]
    })
    wrapper.unmount()
  })
})
