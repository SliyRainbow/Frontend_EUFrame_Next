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
import { buildOptions, getDefaultFetcher, unwrap } from '../http'
import type { AdminServiceOptions } from './types'
import type { UploadCategoryKey } from '../../types/system'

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
    () => fetcher<AdminSysConfig[] | null>(
      '/api/admin/system/configs',
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ),
    'api.admin.fetchAllAdminSystemConfigs'
  )
  return list ?? []
}

export async function fetchAdminSystemConfig(
  key: string,
  options: AdminServiceOptions = {}
): Promise<AdminSysConfig | null> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<AdminSysConfig | null>(
      `/api/admin/system/config/${encodeURIComponent(key)}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ),
    'api.admin.fetchAdminSystemConfig'
  )
}

export async function saveAdminSystemConfig(
  config: AdminSysConfig,
  options: AdminServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<void>(
      '/api/admin/system/config',
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: config, signal: options.signal })
    ),
    'api.admin.saveAdminSystemConfig'
  )
}

/** 上传设置页的格式清单：每类可选的扩展名（缺省全部放行）、缺省大小与上限，均以 MB 计 */
export interface AdminUploadCategory {
  key: UploadCategoryKey
  formats: string[]
  defaultMaxSizeMb: number
  ceilingMb: number
}

export async function fetchAdminUploadCategories(
  options: AdminServiceOptions = {}
): Promise<AdminUploadCategory[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const list = await unwrap(
    () => fetcher<AdminUploadCategory[] | null>(
      '/api/admin/system/upload-policy/catalog',
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ),
    'api.admin.fetchAdminUploadCategories'
  )
  return list ?? []
}

/** 测试邮件卡在了哪一步；与后端 MailDeliveryException.Failure 一一对应 */
export type MailTestFailure = 'NOT_CONFIGURED' | 'CONNECTION' | 'TLS' | 'AUTHENTICATION' | 'RECIPIENT_REJECTED' | 'OTHER'

export interface MailTestResult {
  delivered: boolean
  failure: MailTestFailure | null
  /** 邮件服务器或客户端的原话；发出去了为空串 */
  detail: string
}

/**
 * 用已保存的邮件设置真的发一封测试邮件（仅管理员）。
 * 后端契约：POST /api/admin/system/mail/test { recipient } -> Result<MailTestResult>；
 * 发不出去也是 200，结果里说明原因。
 */
export async function sendAdminTestMail(
  recipient: string,
  options: AdminServiceOptions = {}
): Promise<MailTestResult> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<MailTestResult>(
      '/api/admin/system/mail/test',
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: { recipient }, signal: options.signal })
    ),
    'api.admin.sendAdminTestMail'
  )
  return { delivered: result.delivered === true, failure: result.failure ?? null, detail: result.detail ?? '' }
}
