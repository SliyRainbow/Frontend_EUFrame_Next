/**
 * 验证不同反馈输入映射到 Toast 标题、描述及图标的规则。
 */
import { useFeedback } from '../../app/composables/ui/useFeedback'
import { resetToastMocks, toastEntries, toastSpy } from '#imports'

vi.mock('../../app/composables/ui/useToast', async () => {
  const { useToast } = await import('#imports')
  return { useToast }
})

describe('useFeedback', () => {
  beforeEach(() => resetToastMocks())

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
