/**
 * 系统配置 composable（结构化设置页用）。
 *
 * 一次性 loadAll() 拉全部配置，按 configKey 存入 map；UI 层（schema 驱动）据此
 * 装配各分组表单。保存仍按 key 走 POST，整组 JSON upsert。
 *
 * configValue 是 JSON map，具体字段由前端 schema 描述并渲染。
 */
import { ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import {
  fetchAllAdminSystemConfigs,
  saveAdminSystemConfig,
  type AdminSysConfig
} from '../../features/system/api/system-admin'

export function useAdminSystemConfig() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  /** configKey -> 该配置的 value map（缺失即未配置过） */
  const configs = ref<Record<string, Record<string, unknown>>>({})
  const pending = ref(false)
  const error = ref<unknown>(null)
  const loaded = ref(false)
  const { sessionKey } = useAuthSession()
  const reads = useRequestScope(sessionKey)
  const writes = useRequestScope(sessionKey)
  watch(sessionKey, () => {
    configs.value = {}
    pending.value = loaded.value = false
    error.value = null
  }, { flush: 'sync' })

  async function loadAll() {
    const request = reads.begin(true)
    pending.value = true
    loaded.value = false
    error.value = null
    try {
      const list = await fetchAllAdminSystemConfigs({ apiBase, signal: request.signal })
      if (!request.current()) return false
      const next: Record<string, Record<string, unknown>> = {}
      for (const item of list) {
        next[item.configKey] = item.configValue ?? {}
      }
      configs.value = next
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

  /** 取某分组当前已存的值（不存在则空对象）。 */
  function getSection(key: string): Record<string, unknown> {
    return configs.value[key] ?? {}
  }

  /**
   * @param secretFields 只写不读的字段（邮件密码、支付密钥等）：后端回读时总是空串，
   *   缓存里也记成空串，不在页面内存里留着明文
   */
  async function save(next: AdminSysConfig, secretFields: readonly string[] = []) {
    if (!loaded.value || pending.value) return false
    const request = writes.begin()
    const stored = getSection(next.configKey)
    const merged: Record<string, unknown> = {
      ...stored,
      ...(next.configValue ?? {})
    }
    for (const field of secretFields) merged[field] = ''
    // 只提交当前视图的字段；公告与维护共用配置记录，不能把缓存中的维护字段带入公告请求。
    try {
      await saveAdminSystemConfig(next, { apiBase, signal: request.signal })
      if (!request.current()) return false
      // 同一后端记录可能拆成多个管理视图；保存时合并，避免覆盖其它视图字段。
      configs.value = { ...configs.value, [next.configKey]: merged }
      return true
    } catch (err) {
      if (request.current()) throw err
      return false
    } finally { request.finish() }
  }

  return {
    configs,
    pending,
    loaded,
    error,
    loadAll,
    getSection,
    save
  }
}
