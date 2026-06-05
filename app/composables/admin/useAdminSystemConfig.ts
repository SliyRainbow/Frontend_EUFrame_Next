/**
 * 系统配置 composable：按 key 单条加载 / 保存。
 *
 * configValue 是 JSON map，UI 层负责把它渲染成具体表单字段。
 * 这里只管状态机：加载 → 编辑（draft）→ 保存 → 重新加载校对。
 */
import { ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  fetchAdminSystemConfig,
  saveAdminSystemConfig,
  type AdminSysConfig
} from '../../services/admin/system'

export function useAdminSystemConfig() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const data = ref<AdminSysConfig | null>(null)
  const pending = ref(false)
  const error = ref<unknown>(null)

  async function load(key: string) {
    pending.value = true
    error.value = null
    try {
      data.value = await fetchAdminSystemConfig(key, { apiBase })
    } catch (err) {
      error.value = err
      throw err
    } finally {
      pending.value = false
    }
  }

  async function save(next: AdminSysConfig) {
    await saveAdminSystemConfig(next, { apiBase })
    await load(next.configKey)
  }

  return {
    data,
    pending,
    error,
    load,
    save
  }
}
