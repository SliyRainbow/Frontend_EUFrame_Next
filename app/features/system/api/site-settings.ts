/**
 * 公开站点设置服务（无需登录）。
 *
 * 后端契约：GET /api/v1/system/settings -> ApiData<PublicSiteSettings>
 *   只返回安全白名单字段（功能模块开关 / 站点信息 / 注册策略 / 公告等），
 *   绝不含邮件密码、存储密钥等敏感项。
 *
 * 用途：前台据此渲染导航显隐、页脚版权/备案、维护与公告提示。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import type { PublicSiteSettings } from '../../../types/system'

export interface SiteSettingsServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
}

export async function fetchPublicSiteSettings(
  options: SiteSettingsServiceOptions = {}
): Promise<PublicSiteSettings> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<PublicSiteSettings>(
      '/api/v1/system/settings',
      buildOptions({ apiBase: options.apiBase })
    ),
    'api.system.fetchPublicSiteSettings'
  )
}
