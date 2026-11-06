/**
 * 入驻申请的页面状态机。
 *
 * 重点不是「能不能调通接口」（那是 api 层的事），而是界面据以渲染的判断：
 * 什么时候该给表单、两个动作的忙碌标记会不会互相污染、失败后按钮能不能恢复。
 */
import { useMerchantApplication } from '../../app/composables/commerce/useMerchantApplication'
import type { MerchantApplication } from '../../app/features/commerce/model/merchant-application'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { effectScope } from 'vue'

function application(overrides: Partial<MerchantApplication> = {}): MerchantApplication {
  return {
    id: '1',
    applicantUserId: '7',
    shopName: '周边小铺',
    intendedProducts: '亚克力立牌',
    formVersion: 1,
    extraFields: {},
    status: 'PENDING',
    reviewNote: null,
    reviewedAt: null,
    merchantId: null,
    ...overrides
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

describe('useMerchantApplication', () => {
  it('offers the form to somebody who has never applied', async () => {
    const state = useMerchantApplication({ loader: async () => null })

    await state.refresh()

    expect(state.loaded.value).toBe(true)
    expect(state.application.value).toBeNull()
    expect(state.canSubmit.value).toBe(true)
  })

  it('hides the form while an application is pending or already approved', async () => {
    for (const status of ['PENDING', 'APPROVED'] as const) {
      const state = useMerchantApplication({ loader: async () => application({ status }) })
      await state.refresh()
      expect(state.canSubmit.value, status).toBe(false)
    }
  })

  it('offers the form again after a rejection or a withdrawal', async () => {
    for (const status of ['REJECTED', 'WITHDRAWN'] as const) {
      const state = useMerchantApplication({ loader: async () => application({ status }) })
      await state.refresh()
      expect(state.canSubmit.value, status).toBe(true)
    }
  })

  it('does not expose the form before the first load settles', () => {
    const state = useMerchantApplication({ loader: async () => null })

    // 未加载完就给表单，会让已在审核中的用户看到一个交了必然失败的表单。
    expect(state.loaded.value).toBe(false)
    expect(state.canSubmit.value).toBe(false)
  })

  it('keeps submit and withdraw busy flags independent', async () => {
    const pending = deferred<MerchantApplication>()
    const state = useMerchantApplication({
      loader: async () => application(),
      withdrawer: () => pending.promise
    })
    await state.refresh()

    const withdrawing = state.withdraw()
    expect(state.withdrawing.value).toBe(true)
    // 共用一个标记的话，撤回会把提交按钮也转成加载态。
    expect(state.submitting.value).toBe(false)

    pending.resolve(application({ status: 'WITHDRAWN' }))
    await withdrawing
    expect(state.withdrawing.value).toBe(false)
    expect(state.canSubmit.value).toBe(true)
  })

  it('ignores a second submit while the first is still in flight', async () => {
    const pending = deferred<MerchantApplication>()
    const submitter = vi.fn(() => pending.promise)
    const state = useMerchantApplication({ loader: async () => null, submitter })
    await state.refresh()

    const first = state.submit({ shopName: 'A', intendedProducts: 'B' })
    void state.submit({ shopName: 'A', intendedProducts: 'B' })

    expect(submitter).toHaveBeenCalledTimes(1)
    pending.resolve(application())
    await first
  })

  it('clears the busy flag when the request fails so the button recovers', async () => {
    const state = useMerchantApplication({
      loader: async () => null,
      submitter: async () => { throw new Error('boom') }
    })
    await state.refresh()

    await expect(state.submit({ shopName: 'A', intendedProducts: 'B' })).rejects.toThrow('boom')

    // 错误提示由全局 http 钩子负责；这里只要保证按钮不会永远卡在加载中。
    expect(state.submitting.value).toBe(false)
  })

  it('surfaces the latest decision so the page can show the reviewer note', async () => {
    const state = useMerchantApplication({
      loader: async () => application({ status: 'REJECTED', reviewNote: '缺少联系方式' })
    })

    await state.refresh()

    expect(state.status.value).toBe('REJECTED')
    expect(state.application.value?.reviewNote).toBe('缺少联系方式')
  })

  it('ignores an old submit and clears private application state after logout', async () => {
    const scope = effectScope()
    const pending = deferred<MerchantApplication>()
    const state = scope.run(() => useMerchantApplication({ loader: async () => null, submitter: () => pending.promise }))!
    await state.refresh()
    const submitting = state.submit({ shopName: 'private', intendedProducts: 'private' })
    useAuthSession().invalidateSession()
    expect(state.submitting.value).toBe(false)
    pending.resolve(application())
    expect(await submitting).toBe(false)
    expect(state.application.value).toBeNull()
    expect(state.canSubmit.value).toBe(false)
    scope.stop()
  })

  it('keeps a withdrawal result when an earlier refresh completes later', async () => {
    const scope = effectScope()
    const pending = deferred<MerchantApplication | null>()
    const loader = vi.fn().mockResolvedValueOnce(application()).mockReturnValueOnce(pending.promise)
    const state = scope.run(() => useMerchantApplication({ loader, withdrawer: async () => application({ status: 'WITHDRAWN' }) }))!
    await state.refresh()
    const reading = state.refresh()
    await state.withdraw()
    pending.resolve(application())
    await reading
    expect(state.status.value).toBe('WITHDRAWN')
    expect(state.loading.value).toBe(false)
    scope.stop()
  })

  it('marks a failed lookup for retry and recovers without pretending no application exists', async () => {
    const state = useMerchantApplication({ loader: vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(application()) })
    await state.refresh()
    expect(state.failed.value).toBe(true)
    expect(state.canSubmit.value).toBe(false)
    await state.refresh()
    expect(state.failed.value).toBe(false)
    expect(state.status.value).toBe('PENDING')
  })
})
