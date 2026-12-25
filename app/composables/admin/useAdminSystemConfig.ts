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
} from '../../features/system/api/admin'

export function useAdminSystemConfig() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  /** configKey -> 该配置的 value map（缺失即未配置过） */
  const configs = ref<Record<string, Record<string, unknown>>>({})
  /** configKey -> 已在后端加密库中非空保存过的敏感字段集合（仅布尔存在性，零明文） */
  const configuredSecrets = ref<Record<string, string[]>>({})
  const pending = ref(false)
  const error = ref<unknown>(null)
  const loaded = ref(false)
  const { sessionKey } = useAuthSession()
  const reads = useRequestScope(sessionKey)
  const writes = useRequestScope(sessionKey)
  watch(sessionKey, () => {
    configs.value = {}
    configuredSecrets.value = {}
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
      const secretsNext: Record<string, string[]> = {}
      for (const item of list) {
        next[item.configKey] = item.configValue ?? {}
        if (Array.isArray(item.configuredSecrets)) {
          secretsNext[item.configKey] = [...item.configuredSecrets]
        }
      }
      configs.value = next
      configuredSecrets.value = secretsNext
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
      const updatedConfigs: Record<string, Record<string, unknown>> = {
        ...configs.value,
        [next.configKey]: merged
      }
      // 同步后端双向单轨关联开关，避免跨分组切换时读取到陈旧缓存
      if (next.configKey === 'feature_modules' && typeof next.configValue?.market === 'boolean') {
        updatedConfigs.mall_policy = { ...(updatedConfigs.mall_policy ?? {}), mallEnabled: next.configValue.market }
      } else if (next.configKey === 'mall_policy' && typeof next.configValue?.mallEnabled === 'boolean') {
        updatedConfigs.feature_modules = { ...(updatedConfigs.feature_modules ?? {}), market: next.configValue.mallEnabled }
      }
      configs.value = updatedConfigs

      if (secretFields.length > 0) {
        const existingSecrets = new Set(configuredSecrets.value[next.configKey] ?? [])
        for (const field of secretFields) {
          const submitted = next.configValue?.[field]
          if (typeof submitted === 'string' && submitted.trim()) {
            existingSecrets.add(field)
          }
        }
        configuredSecrets.value = {
          ...configuredSecrets.value,
          [next.configKey]: [...existingSecrets]
        }
      }
      return true
    } catch (err) {
      if (request.current()) throw err
      return false
    } finally { request.finish() }
  }

  function hasSecret(configKey: string, fieldKey: string): boolean {
    return configuredSecrets.value[configKey]?.includes(fieldKey) ?? false
  }

  return {
    configs,
    configuredSecrets,
    pending,
    loaded,
    error,
    loadAll,
    getSection,
    hasSecret,
    save
  }
}
