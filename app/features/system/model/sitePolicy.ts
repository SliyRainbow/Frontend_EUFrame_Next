/**
 * 公开站点访问策略的纯领域判定：维护模式、游客浏览开关、功能模块开关与论坛游客可见性。
 *
 * 与 Nuxt 路由中间件和根组件分离，便于纯函数单测与 SSR/CSR 双端一致复用。
 */
import type { PublicSiteSettings } from '../../../types/system'
import { safeInternalRoute } from '../../../utils/safeUrl'

export type ModuleSettingKey = keyof PublicSiteSettings['modules']

export const MAINTENANCE_ROUTE_PATH = '/maintenance'

const ROUTE_MODULE_PREFIXES: ReadonlyArray<{ prefix: string, module: ModuleSettingKey }> = [
  { prefix: '/video', module: 'video' },
  { prefix: '/music', module: 'music' },
  { prefix: '/gallery', module: 'gallery' },
  { prefix: '/literature', module: 'literature' },
  { prefix: '/games', module: 'games' },
  { prefix: '/community', module: 'community' },
  { prefix: '/market', module: 'market' },
  { prefix: '/account/content-pass', module: 'contentPass' },
  { prefix: '/account/decorations', module: 'decorations' },
  { prefix: '/account/decoration-shop', module: 'decorations' },
  { prefix: '/account/theme', module: 'userTheme' },
  { prefix: '/search', module: 'search' }
]

const CREATOR_TYPE_MODULE_MAP: Readonly<Record<string, ModuleSettingKey>> = {
  VIDEO: 'video',
  MUSIC: 'music',
  GALLERY: 'gallery',
  LITERATURE: 'literature',
  GAME: 'games',
  FORUM: 'community'
}

function matchesPrefix(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`)
}

/** 解析前台路径对应的功能模块键；管理后台、账号中心、认证回调与文档路径返回 null。 */
export function resolveRouteModuleKey(path: string): ModuleSettingKey | null {
  for (const entry of ROUTE_MODULE_PREFIXES) {
    if (matchesPrefix(path, entry.prefix)) return entry.module
  }
  return null
}

/** 维护模式下仍需放行的第三方认证回调、绑定路径与首次安装向导。 */
export function isMaintenanceExemptPath(path: string): boolean {
  return matchesPrefix(path, '/auth') || matchesPrefix(path, '/setup')
}

/** 关闭全站游客浏览后仍向未登录访客开放的第三方认证回调、OAuth 授权入口、协议文档与首次安装向导路径。 */
export function isGuestExemptPath(path: string): boolean {
  return matchesPrefix(path, '/auth')
    || matchesPrefix(path, '/oauth')
    || matchesPrefix(path, '/docs')
    || matchesPrefix(path, '/setup')
}

/** 校验并清洗维护结束后的回跳路径，仅允许站内非维护相对路径，阻断开放重定向与反斜杠混淆。 */
export function resolveSafeMaintenanceReturnPath(rawRedirect: unknown): string {
  const candidate = Array.isArray(rawRedirect) ? rawRedirect[0] : rawRedirect
  if (typeof candidate !== 'string') return '/'
  const safe = safeInternalRoute(candidate, '')
  if (!safe) return '/'
  const pathname = safe.split(/[?#]/, 1)[0] || '/'
  if (matchesPrefix(pathname, MAINTENANCE_ROUTE_PATH)) return '/'
  return safe
}

/** 是否应将当前访问拦截至全站维护状态页。 */
export function shouldRenderMaintenanceView(input: {
  path: string
  settings: PublicSiteSettings
  isAdministrator: boolean
}): boolean {
  if (!input.settings.announcement.maintenanceMode) return false
  if (input.isAdministrator) return false
  if (isMaintenanceExemptPath(input.path)) return false
  // 未登录访问 /admin/** 交给认证守卫引导至维护页唤起登录弹窗，供管理员完成登录进入后台
  if (matchesPrefix(input.path, '/admin')) return false
  return true
}

export type RoutePolicyDecision =
  | { action: 'allow' }
  | { action: 'redirect', to: string | { path: string, query: { redirect: string } } }
  /** 目标路由要求先完成身份认证；landingPath 指定无安全前置页时的公开承载路由。 */
  | { action: 'auth', redirect: string, landingPath: '/' | '/docs' | typeof MAINTENANCE_ROUTE_PATH }

/** 评估目标路由在当前站点设置与会话身份下是否允许进入、需重定向或需唤起认证弹窗。 */
export function evaluateRoutePolicy(input: {
  path: string
  fullPath: string
  redirectQuery?: unknown
  settings: PublicSiteSettings
  isAuthenticated: boolean
  isAdministrator: boolean
}): RoutePolicyDecision {
  const { path, fullPath, redirectQuery, settings, isAuthenticated, isAdministrator } = input
  const onMaintenancePage = matchesPrefix(path, MAINTENANCE_ROUTE_PATH)

  // 维护模式：超级管理员畅行；普通访客统一收敛至独立 /maintenance 路由
  if (settings.announcement.maintenanceMode) {
    if (isAdministrator) {
      if (onMaintenancePage) {
        return { action: 'redirect', to: resolveSafeMaintenanceReturnPath(redirectQuery) }
      }
      return { action: 'allow' }
    }
    if (isMaintenanceExemptPath(path) || onMaintenancePage) {
      return { action: 'allow' }
    }
    if (matchesPrefix(path, '/admin') && !isAuthenticated) {
      return { action: 'auth', redirect: fullPath, landingPath: MAINTENANCE_ROUTE_PATH }
    }
    return {
      action: 'redirect',
      to: fullPath === '/'
        ? MAINTENANCE_ROUTE_PATH
        : { path: MAINTENANCE_ROUTE_PATH, query: { redirect: fullPath } }
    }
  }

  // 非维护状态下访问 /maintenance 自动回跳原目标页或首页
  if (onMaintenancePage) {
    return { action: 'redirect', to: resolveSafeMaintenanceReturnPath(redirectQuery) }
  }

  // 全站游客浏览开关：未登录访客除第三方认证回调与协议文档外统一收敛至公开文档承载页唤起登录弹窗
  if (!settings.registration.allowGuestBrowse && !isAuthenticated && !isGuestExemptPath(path)) {
    return { action: 'auth', redirect: fullPath, landingPath: '/docs' }
  }

  // 功能模块开关：已关闭的前台模块重定向回首页（不影响 /admin/**）
  const moduleKey = resolveRouteModuleKey(path)
  if (moduleKey && settings.modules[moduleKey] === false) {
    return { action: 'redirect', to: '/' }
  }

  // 社区论坛游客可见性开关
  if (matchesPrefix(path, '/community') && !settings.community.allowGuestView && !isAuthenticated) {
    return { action: 'auth', redirect: fullPath, landingPath: '/' }
  }

  return { action: 'allow' }
}

/** 判断创作中心新建投稿品类在当前模块开关下是否开放。 */
export function isCreatorPublishTypeEnabled(
  type: string,
  modules: PublicSiteSettings['modules']
): boolean {
  const key = CREATOR_TYPE_MODULE_MAP[type]
  return !key || modules[key] !== false
}
