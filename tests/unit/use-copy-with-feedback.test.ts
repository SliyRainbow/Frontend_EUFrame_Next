/**
 * 验证 useCopyWithFeedback 的空文本守卫、剪贴板缺失处理、成功/失败提示及过期请求静默行为。
 */
import { useCopyWithFeedback } from '../../app/composables/ui/useCopyWithFeedback'
import { resetToastMocks, toastEntries, toastSpy } from '#imports'

vi.mock('../../app/composables/ui/useToast', async () => {
  const { useToast } = await import('#imports')
  return { useToast }
})

const originalClipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard')

function setClipboard(value: { writeText?: (text: string) => Promise<void> } | undefined) {
  Object.defineProperty(navigator, 'clipboard', {
    value,
    configurable: true,
    writable: true
  })
}

function restoreClipboard() {
  if (originalClipboardDescriptor) {
    Object.defineProperty(navigator, 'clipboard', originalClipboardDescriptor)
  } else {
    delete (navigator as { clipboard?: unknown }).clipboard
  }
}

describe('useCopyWithFeedback', () => {
  beforeEach(() => {
    resetToastMocks()
    restoreClipboard()
  })

  afterEach(() => {
    restoreClipboard()
  })

  it('returns false without touching clipboard or toasts when text is empty or nullish', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined)
    setClipboard({ writeText })

    const { copyText } = useCopyWithFeedback()

    expect(await copyText('', { successMessage: '已复制', errorMessage: '复制失败' })).toBe(false)
    expect(await copyText(null, { successMessage: '已复制', errorMessage: '复制失败' })).toBe(false)
    expect(await copyText(undefined, { successMessage: '已复制', errorMessage: '复制失败' })).toBe(false)
    expect(writeText).not.toHaveBeenCalled()
    expect(toastSpy).not.toHaveBeenCalled()
  })

  it('returns false quietly when clipboard API is missing and errorMessage is omitted', async () => {
    setClipboard(undefined)

    const { copyText } = useCopyWithFeedback()
    const ok = await copyText('ORD-2026', { successMessage: '已复制' })

    expect(ok).toBe(false)
    expect(toastSpy).not.toHaveBeenCalled()
  })

  it('shows error toast when clipboard API is missing and errorMessage is provided', async () => {
    setClipboard(undefined)

    const { copyText } = useCopyWithFeedback()
    const ok = await copyText('ORD-2026', {
      successMessage: '已复制',
      errorMessage: '复制失败'
    })

    expect(ok).toBe(false)
    expect(toastSpy).toHaveBeenCalledTimes(1)
    expect(toastEntries[0]).toMatchObject({
      title: '复制失败',
      color: 'error'
    })
  })

  it('suppresses error toast when clipboard API is missing and isCurrent returns false', async () => {
    setClipboard(undefined)

    const { copyText } = useCopyWithFeedback()
    const ok = await copyText('ORD-2026', {
      successMessage: '已复制',
      errorMessage: '复制失败',
      isCurrent: () => false
    })

    expect(ok).toBe(false)
    expect(toastSpy).not.toHaveBeenCalled()
  })

  it('writes text to clipboard and shows success toast on resolve', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined)
    setClipboard({ writeText })

    const { copyText } = useCopyWithFeedback()
    const ok = await copyText('ORD-2026', {
      successMessage: '订单号已复制',
      errorMessage: '复制失败'
    })

    expect(ok).toBe(true)
    expect(writeText).toHaveBeenCalledWith('ORD-2026')
    expect(toastSpy).toHaveBeenCalledTimes(1)
    expect(toastEntries[0]).toMatchObject({
      description: '订单号已复制',
      color: 'success'
    })
  })

  it('shows error toast and returns false when clipboard write rejects and errorMessage is provided', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockRejectedValue(new Error('Permission denied'))
    setClipboard({ writeText })

    const { copyText } = useCopyWithFeedback()
    const ok = await copyText('ORD-2026', {
      successMessage: '订单号已复制',
      errorMessage: '复制失败'
    })

    expect(ok).toBe(false)
    expect(writeText).toHaveBeenCalledWith('ORD-2026')
    expect(toastSpy).toHaveBeenCalledTimes(1)
    expect(toastEntries[0]).toMatchObject({
      title: '复制失败',
      color: 'error'
    })
  })

  it('handles clipboard rejection cleanly without toast when errorMessage is omitted', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockRejectedValue(new Error('Permission denied'))
    setClipboard({ writeText })

    const { copyText } = useCopyWithFeedback()
    const ok = await copyText('/api/v1/openapi.json', {
      successMessage: '已复制接口路径'
    })

    expect(ok).toBe(false)
    expect(toastSpy).not.toHaveBeenCalled()
  })

  it('suppresses success toast when isCurrent becomes false before writeText resolves', async () => {
    let resolveWrite!: () => void
    const writeText = vi.fn<(text: string) => Promise<void>>().mockImplementation(
      () => new Promise<void>((resolve) => { resolveWrite = resolve })
    )
    setClipboard({ writeText })

    let current = true
    const { copyText } = useCopyWithFeedback()
    const pending = copyText('ORD-2026', {
      successMessage: '订单号已复制',
      isCurrent: () => current
    })

    current = false
    resolveWrite()

    expect(await pending).toBe(true)
    expect(toastSpy).not.toHaveBeenCalled()
  })

  it('suppresses error toast when isCurrent becomes false before writeText rejects', async () => {
    let rejectWrite!: (reason?: unknown) => void
    const writeText = vi.fn<(text: string) => Promise<void>>().mockImplementation(
      () => new Promise<void>((_resolve, reject) => { rejectWrite = reject })
    )
    setClipboard({ writeText })

    let current = true
    const { copyText } = useCopyWithFeedback()
    const pending = copyText('ORD-2026', {
      successMessage: '订单号已复制',
      errorMessage: '复制失败',
      isCurrent: () => current
    })

    current = false
    rejectWrite(new Error('Permission denied'))

    expect(await pending).toBe(false)
    expect(toastSpy).not.toHaveBeenCalled()
  })

  it('supports structured title-only success toast payloads', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined)
    setClipboard({ writeText })

    const { copyText } = useCopyWithFeedback()
    const ok = await copyText('https://example.com/topic/42', {
      successMessage: { title: '链接已复制' }
    })

    expect(ok).toBe(true)
    expect(writeText).toHaveBeenCalledWith('https://example.com/topic/42')
    expect(toastSpy).toHaveBeenCalledTimes(1)
    expect(toastEntries[0]).toMatchObject({
      title: '链接已复制',
      color: 'success'
    })
    expect(toastEntries[0]?.description).toBeUndefined()
  })

  it('supports structured error toast payloads on clipboard rejection and missing API', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockRejectedValue(new Error('Permission denied'))
    setClipboard({ writeText })

    const { copyText } = useCopyWithFeedback()
    const rejectedOk = await copyText('https://example.com/topic/42', {
      successMessage: { title: '链接已复制' },
      errorMessage: { title: '复制失败', description: '请检查剪贴板权限' }
    })

    expect(rejectedOk).toBe(false)
    expect(toastSpy).toHaveBeenCalledTimes(1)
    expect(toastEntries[0]).toMatchObject({
      title: '复制失败',
      description: '请检查剪贴板权限',
      color: 'error'
    })

    setClipboard(undefined)
    const missingApiOk = await copyText('https://example.com/topic/42', {
      successMessage: { title: '链接已复制' },
      errorMessage: { title: '当前环境不支持复制' }
    })

    expect(missingApiOk).toBe(false)
    expect(toastSpy).toHaveBeenCalledTimes(2)
    expect(toastEntries[1]).toMatchObject({
      title: '当前环境不支持复制',
      color: 'error'
    })
    expect(toastEntries[1]?.description).toBeUndefined()
  })
})
