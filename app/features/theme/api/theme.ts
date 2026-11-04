import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeThemeSettings, type ThemeSettings } from '../model/theme-settings'

/**
 * 我的主题：每人一份，只认登录身份（接口不接受 userId）。
 * 设置在边界上按 normalizeThemeSettings 再过一遍，进页面的永远是合法的一份。
 */
export interface ThemeRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

export interface MyTheme {
  /** 用没用着；停用时设置还在 */
  enabled: boolean
  settings: ThemeSettings
  updatedAt: string
}

interface MyThemeApiView {
  enabled: boolean
  schemaVersion: number
  settings: unknown
  updatedAt: string
}

/** 资料接口里带的「正在用的主题」。 */
export interface ActiveThemeApiView {
  schemaVersion: number
  settings: unknown
}

const PATH = '/api/users/me/theme'

/** 资料里正在用的主题 → 设置；没有为 null。 */
export function mapActiveTheme(view: ActiveThemeApiView | null | undefined): ThemeSettings | null {
  return view && typeof view === 'object' ? normalizeThemeSettings(view.settings) : null
}

function mapMyTheme(view: MyThemeApiView): MyTheme {
  return { enabled: view.enabled === true, settings: normalizeThemeSettings(view.settings), updatedAt: view.updatedAt }
}

/** 自己的主题，用没用着都给；还没做过为 null。 */
export async function fetchMyTheme(options: ThemeRequestOptions = {}): Promise<MyTheme | null> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const view = await unwrap(
    () => fetcher<MyThemeApiView | null>(PATH, buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.theme.fetch'
  )
  return view ? mapMyTheme(view) : null
}

/** 整份保存，并决定用不用它。 */
export async function saveMyTheme(
  input: { enabled: boolean; settings: ThemeSettings },
  options: ThemeRequestOptions = {}
): Promise<MyTheme> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const view = await unwrap(
    () => fetcher<MyThemeApiView>(PATH, buildOptions({
      apiBase: options.apiBase, method: 'PUT', body: input, signal: options.signal
    })),
    'api.theme.save'
  )
  return mapMyTheme(view)
}

/** 删掉自己的主题，回到站点默认的样子。 */
export async function resetMyTheme(options: ThemeRequestOptions = {}): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<null>(PATH, buildOptions({ apiBase: options.apiBase, method: 'DELETE', signal: options.signal })),
    'api.theme.reset'
  )
}
