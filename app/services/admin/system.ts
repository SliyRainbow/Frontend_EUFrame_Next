/**
 * 管理后台系统配置服务。
 *
 * 后端契约（euframe-admin AdminSystemController）：
 *   GET  /api/admin/system/config/{key} -> Result<SysConfig | null>
 *   POST /api/admin/system/config       -> Result<void>  body: SysConfig
 *
 * SysConfig 是 K-V + JSON value 的通用配置表。configValue 由后端 JsonMapConverter
 * 转换，前端拿到即是 Map<string, unknown>。常见 key（仅供参考，不做枚举强约束）：
 *   "site_basic", "oss_config", "mail_config" 等。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../http'
import type { AdminServiceOptions } from './dashboard'

export interface AdminSysConfig {
  configKey: string
  configName?: string | null
  configValue?: Record<string, unknown> | null
  description?: string | null
}

/**
 * 批量拉取所有配置项，供设置页一次加载（按 key 装配各分组表单）。
 * 后端契约：GET /api/admin/system/configs -> Result<SysConfig[]>
 */
export async function fetchAllAdminSystemConfigs(
  options: AdminServiceOptions = {}
): Promise<AdminSysConfig[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const list = await unwrap(
    fetcher<AdminSysConfig[] | null>(
      '/api/admin/system/configs',
      buildOptions({ apiBase: options.apiBase })
    ),
    '系统配置加载失败'
  )
  return list ?? []
}

export async function fetchAdminSystemConfig(
  key: string,
  options: AdminServiceOptions = {}
): Promise<AdminSysConfig | null> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<AdminSysConfig | null>(
      `/api/admin/system/config/${encodeURIComponent(key)}`,
      buildOptions({ apiBase: options.apiBase })
    ),
    '系统配置加载失败'
  )
}

export async function saveAdminSystemConfig(
  config: AdminSysConfig,
  options: AdminServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    fetcher<void>(
      '/api/admin/system/config',
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: config })
    ),
    '系统配置保存失败'
  )
}
