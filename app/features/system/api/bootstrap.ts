/**
 * 首次建站安装向导接口客户端。
 *
 * 对应后端：
 *   - `GET /api/v1/system/bootstrap`：查询站点是否已创建首个活跃超级管理员
 *   - `POST /api/v1/system/bootstrap`：一次性原子初始化超级管理员、基础站点信息与初始协议文档
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'

export interface SiteBootstrapStatus {
  initialized: boolean
  siteName: string
  usernameMinLength: number
  passwordMinLength: number
}

export interface SiteBootstrapPayload {
  siteName: string
  siteUrl?: string
  slogan?: string
  username: string
  email: string
  nickname?: string
  password: string
}

export interface SiteBootstrapResult {
  adminUserId: string
  username: string
  siteName: string
}

export interface SiteBootstrapOptions {
  apiBase?: string
  fetcher?: Fetcher
}

export async function fetchSiteBootstrapStatus(
  options: SiteBootstrapOptions = {}
): Promise<SiteBootstrapStatus> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<SiteBootstrapStatus>(
      '/api/v1/system/bootstrap',
      buildOptions({ apiBase: options.apiBase })
    ),
    'api.system.fetchSiteBootstrapStatus'
  )
}

export async function initializeSiteBootstrap(
  payload: SiteBootstrapPayload,
  options: SiteBootstrapOptions = {}
): Promise<SiteBootstrapResult> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<SiteBootstrapResult>(
      '/api/v1/system/bootstrap',
      buildOptions({
        apiBase: options.apiBase,
        method: 'POST',
        body: payload
      })
    ),
    'api.system.initializeSiteBootstrap'
  )
}
