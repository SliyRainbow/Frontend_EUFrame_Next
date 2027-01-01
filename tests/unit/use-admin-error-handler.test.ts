/**
 * 验证管理端错误处理助手对 ApiError 静默标记、普通 Error 透传及兜底翻译键优先级的行为。
 */
import { useAdminErrorHandler } from '../../app/composables/admin/useAdminErrorHandler'
import { ApiError } from '../../app/services/http'
import { resetToastMocks, toastEntries, toastSpy, useI18n } from '#imports'

vi.mock('../../app/composables/ui/useToast', async () => {
  const { useToast } = await import('#imports')
  return { useToast }
})

describe('useAdminErrorHandler', () => {
  beforeEach(() => {
    resetToastMocks()
    useI18n().setLocale('zh-CN')
  })

  it('marks ApiError as silent and forwards it to feedback.error', () => {
    const handleError = useAdminErrorHandler()
    const error = new ApiError(400, '参数校验失败', 'validation.failed', {
      type: 'about:blank',
      title: 'Bad Request',
      status: 400,
      code: 'validation.failed',
      detail: '参数校验失败'
    })

    expect(error.silent).toBe(false)
    handleError(error)

    expect(error.silent).toBe(true)
    expect(toastSpy).toHaveBeenCalledTimes(1)
    expect(toastEntries[0]).toMatchObject({
      title: '参数校验失败',
      color: 'error'
    })
  })

  it('forwards plain Error instances to feedback.error without throwing', () => {
    const handleError = useAdminErrorHandler()

    handleError(new Error('unexpected failure'))

    expect(toastSpy).toHaveBeenCalledTimes(1)
    expect(toastEntries[0]).toMatchObject({
      title: 'unexpected failure',
      color: 'error'
    })
  })

  it('uses default admin.common.operationFailed fallback key for non-Error values', () => {
    const handleError = useAdminErrorHandler()
    const { t } = useI18n()

    handleError('raw failure')
    handleError(null)

    expect(toastSpy).toHaveBeenCalledTimes(2)
    expect(toastEntries[0]).toMatchObject({
      title: t('admin.common.operationFailed'),
      color: 'error'
    })
    expect(toastEntries[1]).toMatchObject({
      title: t('admin.common.operationFailed'),
      color: 'error'
    })
  })

  it('uses custom defaultFallbackKey when provided to useAdminErrorHandler', () => {
    const handleError = useAdminErrorHandler('admin.taxonomy.saveFailed')
    const { t } = useI18n()

    handleError({ reason: 'unknown' })

    expect(toastSpy).toHaveBeenCalledTimes(1)
    expect(toastEntries[0]).toMatchObject({
      title: t('admin.taxonomy.saveFailed'),
      color: 'error'
    })
  })

  it('prefers per-call fallbackKey over defaultFallbackKey for non-Error values', () => {
    const handleError = useAdminErrorHandler('admin.taxonomy.saveFailed')
    const { t } = useI18n()

    handleError(undefined, 'admin.taxonomy.loadFailed')

    expect(toastSpy).toHaveBeenCalledTimes(1)
    expect(toastEntries[0]).toMatchObject({
      title: t('admin.taxonomy.loadFailed'),
      color: 'error'
    })
  })
})
