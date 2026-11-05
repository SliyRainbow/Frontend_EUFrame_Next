/**
 * 认证生命周期插件里与作品列表有关的一条：查看者变了（登录、登出、换账号）就作废全部列表。
 *
 * 列表随查看者的分级上限与个性化推荐而变，沿用上一个人的缓存，会把受分级限制的作品、别人的推荐
 * 留给下一个坐到这台电脑前的人。首次运行不作废——那时的列表本来就是按当前身份取的；
 * 同一个人的资料刷新（换了个对象、id 没变）也不作废。
 */
import { effectScope, nextTick } from 'vue'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import lifecyclePlugin from '../../app/plugins/user-business-lifecycle.client'

// vi.hoisted 先于上面的 import 执行：插件模块求值时 defineNuxtPlugin 已经在了
const stubs = vi.hoisted(() => {
  ;(globalThis as { defineNuxtPlugin?: unknown }).defineNuxtPlugin = (plugin: unknown) => plugin
  return { invalidate: vi.fn() }
})

vi.mock('../../app/composables/content/useContentFeed', () => ({ useContentFeedInvalidation: () => stubs.invalidate }))
vi.mock('../../app/composables/auth/useAuthSession', async () => {
  const { computed, ref } = await import('vue')
  const currentUser = ref<{ id: string } | null>(null)
  const revision = ref(0)
  const session = { currentUser, revision, sessionKey: computed(() => `${revision.value}:${currentUser.value?.id ?? ''}`) }
  return { useAuthSession: () => session }
})
vi.mock('../../app/composables/messaging/useMessageCenter', () => ({
  useMessageCenter: () => ({ clearMessageCenter: vi.fn(), disconnect: vi.fn(async () => undefined), ensureReady: vi.fn() })
}))
vi.mock('../../app/composables/user/useCheckIn', () => ({ useCheckIn: () => ({ clearCalendar: vi.fn(), ensureReady: vi.fn() }) }))
vi.mock('../../app/composables/commerce/useMerchantWorkspace', () => ({ useMerchantWorkspace: () => ({ reset: vi.fn() }) }))
vi.mock('../../app/composables/commerce/useMerchantOrderSummary', () => ({ useMerchantOrderSummary: () => ({ reset: vi.fn() }) }))
vi.mock('../../app/composables/commerce/useMerchantAfterSaleSummary', () => ({ useMerchantAfterSaleSummary: () => ({ reset: vi.fn() }) }))

const session = useAuthSession() as unknown as { currentUser: { value: { id: string } | null }, revision: { value: number } }

describe('user business lifecycle plugin', () => {
  it('invalidates every content feed when the viewer changes, and only then', async () => {
    const scope = effectScope()
    scope.run(() => (lifecyclePlugin as unknown as { setup: () => void }).setup())
    expect(stubs.invalidate).not.toHaveBeenCalled()

    session.currentUser.value = { id: '7' }
    await nextTick()
    expect(stubs.invalidate).toHaveBeenCalledTimes(1)

    // 同一个人的资料刷新
    session.currentUser.value = { id: '7' }
    await nextTick()
    expect(stubs.invalidate).toHaveBeenCalledTimes(1)

    session.currentUser.value = { id: '8' }
    await nextTick()
    session.currentUser.value = null
    await nextTick()
    expect(stubs.invalidate).toHaveBeenCalledTimes(3)
    session.currentUser.value = { id: '8' }
    await nextTick()
    session.revision.value++
    await nextTick()
    expect(stubs.invalidate).toHaveBeenCalledTimes(5)
    scope.stop()
  })
})
