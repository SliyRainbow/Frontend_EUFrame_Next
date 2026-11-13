/**
 * 验证 Toast 队列的去重及 Nuxt 应用状态隔离。
 */
import { resetNuxtAppMock } from '#imports'
import { useToast } from '../../app/composables/ui/useToast'

describe('useToast', () => {
  beforeEach(() => resetNuxtAppMock())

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

  it('isolates both queue contents and identifiers between Nuxt applications', () => {
    const first = useToast()
    const initial = first.add({ title: '第一个请求' })
    resetNuxtAppMock()
    const second = useToast()
    const next = second.add({ title: '第二个请求' })

    expect(initial.id).toBe(1)
    expect(next.id).toBe(1)
    expect(first.toasts.value.map(toast => toast.title)).toEqual(['第一个请求'])
    expect(second.toasts.value.map(toast => toast.title)).toEqual(['第二个请求'])
  })
})
