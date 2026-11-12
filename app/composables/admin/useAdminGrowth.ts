/**
 * 成长体系管理 composable：等级 / 任务 / 签到三组规则共用一份。
 *
 * 三组规则后端接口形态一致（GET 列表 / POST 新增或更新 / DELETE 单个；签到例外是整集替换）；
 * 前端也用一份 composable 让 UI 一次性 load + edit + persist，避免分散三个 hook。
 *
 * 用户成长干预放在用户详情页；此处只负责规则。
 */
import { computed, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import {
  deleteAdminLevel,
  deleteAdminTask,
  fetchAdminLevels,
  fetchAdminSignInConfigs,
  fetchAdminTasks,
  saveAdminLevel,
  saveAdminSignInConfigs,
  saveAdminTask,
  type AdminLevelRule,
  type AdminSignInConfig,
  type AdminTaskRule
} from '../../features/user/api/growth-admin'

export function useAdminGrowth() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const levels = ref<AdminLevelRule[]>([])
  const tasks = ref<AdminTaskRule[]>([])
  const signInConfigs = ref<AdminSignInConfig[]>([])

  const pending = ref(false)
  const error = ref<unknown>(null)
  const loaded = ref(false)
  const { sessionKey } = useAuthSession()
  const reads = useRequestScope(sessionKey)
  const writes = useRequestScope(sessionKey)
  watch(sessionKey, () => {
    levels.value = []; tasks.value = []; signInConfigs.value = []
    pending.value = false; loaded.value = false; error.value = null
  }, { flush: 'sync' })

  async function loadAll() {
    const request = reads.begin(true)
    pending.value = true
    loaded.value = false
    error.value = null
    try {
      const [nextLevels, nextTasks, nextSignIn] = await Promise.all([
        fetchAdminLevels({ apiBase, signal: request.signal }),
        fetchAdminTasks({ apiBase, signal: request.signal }),
        fetchAdminSignInConfigs({ apiBase, signal: request.signal })
      ])
      if (!request.current()) return false
      levels.value = nextLevels; tasks.value = nextTasks; signInConfigs.value = nextSignIn
      loaded.value = true
      return true
    } catch (err) {
      if (!request.current()) return false
      error.value = err
      throw err
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  async function persistLevel(rule: AdminLevelRule) {
    return change(signal => saveAdminLevel(rule, { apiBase, signal }), fetchAdminLevels, value => { levels.value = value })
  }
  async function removeLevel(id: number) {
    return change(signal => deleteAdminLevel(id, { apiBase, signal }), fetchAdminLevels, value => { levels.value = value })
  }

  async function persistTask(rule: AdminTaskRule) {
    return change(signal => saveAdminTask(rule, { apiBase, signal }), fetchAdminTasks, value => { tasks.value = value })
  }
  async function removeTask(id: number) {
    return change(signal => deleteAdminTask(id, { apiBase, signal }), fetchAdminTasks, value => { tasks.value = value })
  }

  /** 签到配置后端 POST 整集替换；调用方传当前完整列表 */
  async function persistSignIn(configs: AdminSignInConfig[]) {
    return change(signal => saveAdminSignInConfigs(configs, { apiBase, signal }), fetchAdminSignInConfigs,
      value => { signInConfigs.value = value })
  }

  async function change<T>(save: (signal: AbortSignal) => Promise<void>,
    reload: (options: { apiBase?: string, signal: AbortSignal }) => Promise<T>, apply: (value: T) => void) {
    if (!loaded.value) return false
    const request = writes.begin()
    try {
      await save(request.signal)
      if (!request.current()) return false
      const result = await reload({ apiBase, signal: request.signal })
      if (!request.current()) return false
      apply(result)
      return true
    } catch (err) {
      if (request.current()) throw err
      return false
    } finally { request.finish() }
  }

  return {
    levels: computed(() => levels.value),
    tasks: computed(() => tasks.value),
    signInConfigs: computed(() => signInConfigs.value),
    pending,
    error,
    loaded,
    loadAll,
    persistLevel,
    removeLevel,
    persistTask,
    removeTask,
    persistSignIn
  }
}
