/**
 * 签到业务态：模块级共享，跟 [useAuthSession](./useAuthSession.ts) 同款单例模式。
 *
 * 职责：
 * - 缓存当前月日历视图
 * - 暴露 loadCalendar / signIn 给 UI 调用，UI 不直接 import service
 * - 处理"已签今日"的乐观更新：成功后立即把今天写进 signedDays，避免再发一次 calendar 请求
 *
 * 自动 load：本 composable 不主动监听登录态。由调用方（CheckInPopover）通过
 * watch(isAuthenticated) 决定何时 loadCalendar/clearCalendar，避免模块级 watcher
 * 在多消费者 / 单测场景下闭包错位。
 */
import { computed, ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  fetchSignInCalendar,
  performSignIn,
  type GrowthFetcher,
  type SignInCalendarVO,
  type SignInResultVO
} from '../../services/user/growth'
import { registerLogoutHook, useAuthSession } from '../auth/useAuthSession'

export interface UseCheckInOptions {
  /** 测试桩件：替换默认的 $fetch */
  fetcher?: GrowthFetcher
  /** 测试桩件：覆盖 useRuntimeConfig 的 apiBase */
  apiBase?: string
}

const calendar = ref<SignInCalendarVO | null>(null)
const pending = ref(false)
const error = ref<unknown>(null)
const lastResult = ref<SignInResultVO | null>(null)

function resetState() {
  calendar.value = null
  pending.value = false
  error.value = null
  lastResult.value = null
}

// 登出即清空：避免切换账号后还能看到上一个用户的签到日历。
// 在模块顶层注册一次（hookSet 是 Set，重复注册会去重，但仍然以模块顶层为准）。
registerLogoutHook(resetState)

export function useCheckIn(options: UseCheckInOptions = {}) {
  const { isAuthenticated } = useAuthSession()
  const config = useRuntimeConfig()
  const apiBase = options.apiBase ?? (config.public.apiBase as string | undefined)

  function buildServiceOptions() {
    // service 层签名要求 token，但 cookie 改造后服务端从 cookie 读，不需要前端再传。
    // 用空串占位，http.buildOptions 里 `if (args.token)` 才注入 Authorization 头，空串被跳过。
    const opts: { token: string; fetcher?: GrowthFetcher; apiBase?: string } = { token: '' }
    if (apiBase) opts.apiBase = apiBase
    if (options.fetcher) opts.fetcher = options.fetcher
    return opts
  }

  async function loadCalendar(year?: number, month?: number) {
    if (!isAuthenticated.value) {
      resetState()
      return
    }
    pending.value = true
    error.value = null
    try {
      calendar.value = await fetchSignInCalendar({ year, month }, buildServiceOptions())
    } catch (err) {
      error.value = err
    } finally {
      pending.value = false
    }
  }

  async function signIn() {
    if (!isAuthenticated.value) throw new Error('未登录')
    pending.value = true
    error.value = null
    try {
      const result = await performSignIn(buildServiceOptions())
      lastResult.value = result
      applyOptimisticSignIn(result)
      return result
    } catch (err) {
      error.value = err
      throw err
    } finally {
      pending.value = false
    }
  }

  function applyOptimisticSignIn(result: SignInResultVO) {
    const current = calendar.value
    if (!current) return
    const today = new Date()
    if (today.getFullYear() !== current.year || today.getMonth() + 1 !== current.month) return
    const day = today.getDate()
    const signedDays = current.signedDays.includes(day)
      ? current.signedDays
      : [...current.signedDays, day].sort((a, b) => a - b)
    calendar.value = {
      ...current,
      signedDays,
      signedToday: true,
      continueDays: result.continueDays
    }
  }

  return {
    calendar,
    pending,
    error,
    lastResult,
    canSignIn: computed(() => Boolean(calendar.value) && !calendar.value!.signedToday),
    loadCalendar,
    signIn,
    /** 清空模块级状态——通常在登出 watcher 里调用 */
    clearCalendar: resetState
  }
}
