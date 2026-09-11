/**
 * useFeedback 语义层测试：
 * 验证 string / Error / object 三种入参各自如何映射到 toast.add 调用。
 * 重点是覆盖"成功消息当 description、错误消息当 title"这类语义分流逻辑，
 * 这是业务方观感正确性的保证；测试通过底层 toast observer 读取分发结果。
 */
import { useFeedback } from '../../app/composables/ui/useFeedback'
import { setToastObserver, type Md3ToastInput } from '../../app/composables/ui/useToast'

const toastEntries: Md3ToastInput[] = []
const toastSpy = vi.fn((entry: Md3ToastInput) => toastEntries.push(entry))

describe('useFeedback', () => {
  beforeEach(() => {
    toastEntries.length = 0
    toastSpy.mockClear()
    setToastObserver(toastSpy)
  })

  afterEach(() => setToastObserver(null))

  it('success(string) treats message as description with i18n fallback title', () => {
    useFeedback().success('已收藏')
    expect(toastSpy).toHaveBeenCalledTimes(1)
    expect(toastEntries[0]).toMatchObject({
      title: '操作成功',
      description: '已收藏',
      color: 'success',
      icon: 'i-lucide-check-circle-2'
    })
  })

  it('error(string) promotes message to title', () => {
    useFeedback().error('网络异常')
    expect(toastEntries[0]).toMatchObject({
      title: '网络异常',
      color: 'error',
      icon: 'i-lucide-alert-circle'
    })
    expect(toastEntries[0].description).toBeUndefined()
  })

  it('error(Error) extracts message from instance', () => {
    useFeedback().error(new Error('payload too large'))
    expect(toastEntries[0]).toMatchObject({ title: 'payload too large', color: 'error' })
  })

  it('error(empty Error) falls back to i18n default', () => {
    useFeedback().error(new Error(''))
    expect(toastEntries[0]).toMatchObject({ title: '操作失败，请稍后重试' })
  })

  it('success(null) uses i18n fallback title', () => {
    useFeedback().success(null)
    expect(toastEntries[0]).toMatchObject({ title: '操作成功' })
    expect(toastEntries[0].description).toBeUndefined()
  })

  it('success({title,description}) preserves both fields', () => {
    useFeedback().success({ title: '签到成功', description: '+5 经验 +5 积分' })
    expect(toastEntries[0]).toMatchObject({
      title: '签到成功',
      description: '+5 经验 +5 积分',
      color: 'success'
    })
  })

  it('warning(string) puts message in title (same as error)', () => {
    useFeedback().warning('请先登录')
    expect(toastEntries[0]).toMatchObject({
      title: '请先登录',
      color: 'warning',
      icon: 'i-lucide-alert-triangle'
    })
  })

  it('info(string) puts message in description (same as success)', () => {
    useFeedback().info('提示文字')
    expect(toastEntries[0]).toMatchObject({
      title: '提示',
      description: '提示文字',
      color: 'primary',
      icon: 'i-lucide-info'
    })
  })

  it('object input with empty fields falls back to i18n title', () => {
    useFeedback().success({ title: '', description: '' })
    expect(toastEntries[0]).toMatchObject({ title: '操作成功' })
    expect(toastEntries[0].description).toBeUndefined()
  })
})
