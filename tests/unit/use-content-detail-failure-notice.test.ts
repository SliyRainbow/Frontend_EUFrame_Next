/**
 * 详情页不再渲染红色错误块——取不到数据就停在骨架屏，异常只靠 toast 告知。
 * 这让 SSR 失败成为一个必须单独堵的缺口：客户端请求失败由 http-errors.client.ts
 * 的全局钩子弹 toast，但那是 .client 插件，服务端根本没注册过。
 */
import { mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import { useContentDetailFailureNotice } from '../../app/composables/content/useContentDetailFailureNotice'
import { setToastObserver, type Md3ToastInput } from '../../app/composables/ui/useToast'
import { ApiError } from '../../app/services/http'
import { ratingRestrictedErrorPayload } from '../../app/features/content/api/article-detail'

function mountWith(initialError: unknown) {
  const seen: Md3ToastInput[] = []
  setToastObserver(entry => seen.push(entry))
  const wrapper = mount(defineComponent({
    setup() {
      useContentDetailFailureNotice(ref(initialError), 'game.detail')
      return () => null
    }
  }))
  return { seen, wrapper }
}

describe('useContentDetailFailureNotice', () => {
  afterEach(() => setToastObserver(null))

  it('notifies once when the SSR fetch already failed before hydration', () => {
    const { seen } = mountWith(new ApiError(502, 'Bad Gateway', null, 'api.content.fetchContentArticle'))

    expect(seen).toHaveLength(1)
    // 传输层的技术文案不得出现在 toast 里。
    expect(JSON.stringify(seen[0])).not.toContain('Bad Gateway')
    expect(seen[0]?.title).toBe('内容详情加载失败')
  })

  it('never leaks a raw network error, which carries neither messageKey nor statusCode', () => {
    const { seen } = mountWith(new Error('socket hang up'))

    expect(seen).toHaveLength(1)
    expect(seen[0]?.title).toBe('游戏详情加载失败')
  })

  it('keeps the localized message of errors we created ourselves', () => {
    // 页面对 404 用 createError({ statusCode, message }) —— message 传进去时已本地化。
    const { seen } = mountWith(Object.assign(new Error('游戏资源不存在'), { statusCode: 404 }))

    expect(seen).toHaveLength(1)
    expect(seen[0]?.title).toBe('游戏资源不存在')
  })

  it('stays silent when SSR succeeded', () => {
    const { seen } = mountWith(null)

    expect(seen).toHaveLength(0)
  })

  it('stays silent for rating-restricted content, which renders its own gate', () => {
    const { seen } = mountWith(ratingRestrictedErrorPayload('该内容受内容分级限制'))

    expect(seen).toHaveLength(0)
  })
})
