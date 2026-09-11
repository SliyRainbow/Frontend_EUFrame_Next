/**
 * 成长体系管理 composable：等级 / 任务 / 签到三组规则共用一份。
 *
 * 三组规则后端接口形态一致（GET 列表 / POST 新增或更新 / DELETE 单个；签到例外是整集替换）；
 * 前端也用一份 composable 让 UI 一次性 load + edit + persist，避免分散三个 hook。
 *
 * 用户成长干预（adjust）放在用户详情页，逻辑短平直接；这里也提供导出方便复用。
 */
import { computed, ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  adjustAdminUserGrowth,
  deleteAdminLevel,
  deleteAdminTask,
  fetchAdminLevels,
  fetchAdminSignInConfigs,
  fetchAdminTasks,
  saveAdminLevel,
  saveAdminSignInConfigs,
  saveAdminTask,
  type AdminGrowthAdjustPayload,
  type AdminLevelRule,
  type AdminSignInConfig,
  type AdminTaskRule
} from '../../services/admin/growth'
import type { ApiId } from '../../utils/id'

export function useAdminGrowth() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const levels = ref<AdminLevelRule[]>([])
  const tasks = ref<AdminTaskRule[]>([])
  const signInConfigs = ref<AdminSignInConfig[]>([])

  const pending = ref(false)
  const error = ref<unknown>(null)

  async function loadLevels() {
    levels.value = await fetchAdminLevels({ apiBase })
  }
  async function loadTasks() {
    tasks.value = await fetchAdminTasks({ apiBase })
  }
  async function loadSignIn() {
    signInConfigs.value = await fetchAdminSignInConfigs({ apiBase })
  }

  async function loadAll() {
    pending.value = true
    error.value = null
    try {
      await Promise.all([loadLevels(), loadTasks(), loadSignIn()])
    } catch (err) {
      error.value = err
      throw err
    } finally {
      pending.value = false
    }
  }

  async function persistLevel(rule: AdminLevelRule) {
    await saveAdminLevel(rule, { apiBase })
    await loadLevels()
  }
  async function removeLevel(id: number) {
    await deleteAdminLevel(id, { apiBase })
    await loadLevels()
  }

  async function persistTask(rule: AdminTaskRule) {
    await saveAdminTask(rule, { apiBase })
    await loadTasks()
  }
  async function removeTask(id: number) {
    await deleteAdminTask(id, { apiBase })
    await loadTasks()
  }

  /** 签到配置后端 POST 整集替换；调用方传当前完整列表 */
  async function persistSignIn(configs: AdminSignInConfig[]) {
    await saveAdminSignInConfigs(configs, { apiBase })
    await loadSignIn()
  }

  async function adjustUser(userId: ApiId, payload: AdminGrowthAdjustPayload) {
    await adjustAdminUserGrowth(userId, payload, { apiBase })
  }

  return {
    levels: computed(() => levels.value),
    tasks: computed(() => tasks.value),
    signInConfigs: computed(() => signInConfigs.value),
    pending,
    error,
    loadAll,
    loadLevels,
    loadTasks,
    loadSignIn,
    persistLevel,
    removeLevel,
    persistTask,
    removeTask,
    persistSignIn,
    adjustUser
  }
}
