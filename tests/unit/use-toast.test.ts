/**
 * useToast 可见队列的去重行为。
 *
 * 背景：后端不可用时，一个详情页会并发发出详情 / 评论 / 推荐 / 互动状态等多个请求，
 * 它们各失败一次，全局 http 错误钩子就会连弹四五条一模一样的"服务器开小差了"，
 * 把整个右下角糊满。去重发生在入队这一层，observer 仍能看到每一次请求。
 */
import { setToastObserver, useToast, type Md3ToastInput } from '../../app/composables/ui/useToast'

describe('useToast', () => {
  afterEach(() => setToastObserver(null))

  it('collapses identical toasts that are still visible', () => {
    const { toasts, add } = useToast()
    toasts.value = []

    const first = add({ title: '服务器开小差了，请稍后重试', color: 'error' })
    const second = add({ title: '服务器开小差了，请稍后重试', color: 'error' })
    const third = add({ title: '服务器开小差了，请稍后重试', color: 'error' })

    expect(toasts.value).toHaveLength(1)
    // 返回先到的那条：调用方拿到的 id 仍指向队列里真实存在的 toast，可用于手动 remove。
    expect(second.id).toBe(first.id)
    expect(third.id).toBe(first.id)
    expect(toasts.value[0]?.id).toBe(first.id)
  })

  it('separates toasts that differ in description', () => {
    const { toasts, add } = useToast()
    toasts.value = []

    add({ title: '收藏失败', description: '作品不存在' })
    add({ title: '收藏失败', description: '没有权限' })

    expect(toasts.value).toHaveLength(2)
  })

  it('lets the same message appear again once the earlier one is dismissed', () => {
    const { toasts, add, remove } = useToast()
    toasts.value = []

    const first = add({ title: '网络连接失败' })
    remove(first.id)
    add({ title: '网络连接失败' })

    expect(toasts.value).toHaveLength(1)
  })

  it('still reports every request to the observer, including the collapsed ones', () => {
    const seen: Md3ToastInput[] = []
    setToastObserver(entry => seen.push(entry))
    const { toasts, add } = useToast()
    toasts.value = []

    add({ title: '服务器开小差了，请稍后重试' })
    add({ title: '服务器开小差了，请稍后重试' })

    expect(toasts.value).toHaveLength(1)
    expect(seen).toHaveLength(2)
  })
})
