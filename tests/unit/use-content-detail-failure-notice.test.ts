/**
 * 验证 SSR 失败提示的本地化及权限门禁的静默处理。
 */
import { mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import { useContentDetailFailureNotice } from '../../app/composables/content/useContentDetailFailureNotice'
import { resetToastMocks, toastEntries } from '#imports'
import { ApiError } from '../../app/services/http'
import { ratingRestrictedErrorPayload } from '../../app/features/content/api/article-detail'

vi.mock('../../app/composables/ui/useToast', async () => {
  const { useToast } = await import('#imports')
  return { useToast }
})

function mountWith(initialError: unknown) {
  const wrapper = mount(defineComponent({
    setup() {
      useContentDetailFailureNotice(ref(initialError), 'game.detail')
      return () => null
    }
  }))
  return { seen: toastEntries, wrapper }
}

describe('useContentDetailFailureNotice', () => {
  beforeEach(() => resetToastMocks())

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
