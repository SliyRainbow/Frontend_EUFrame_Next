/**
 * 成长统计、签到日历和等级规则的 API 与传输模型。
 *
 * 请求复用共享 HTTP 配置，业务状态由签到和成长组合函数维护。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../../../services/http'

export interface SignInCalendarVO {
  year: number
  month: number
  daysInMonth: number
  /** 当月 1 号是周几（周一=1..周日=7） */
  firstDayOfWeekMonday: number
  /** 当月 1 号是周几（周日=1..周六=7） */
  firstDayOfWeekSunday: number
  /** 今天落在 month 内的日号；不是当月时为 0 */
  todayDay: number
  signedDays: number[]
  signedToday: boolean
  continueDays: number
  nextCycleDay: number
  nextRewardPoints: number
  nextRewardExp: number
  cycleRewards: CycleRewardVO[]
}

export interface CycleRewardVO {
  dayNumber: number
  rewardPoints: number
  rewardExp: number
  isCycleEnd: boolean
}

export interface SignInResultVO {
  /** ISO yyyy-MM-dd */
  signInDate: string
  cycleDay: number
  rewardPoints: number
  rewardExp: number
  continueDays: number
}

export interface GrowthTaskVO {
  taskCode?: string
  name: string
  description: string | null
  rewardExp: number
  rewardPoints: number
  doneCount: number
  totalCount: number
  isFinished: boolean
}

export interface GrowthExpLogVO {
  description: string
  changeExp: number
  createTime: string
}

export interface LevelRuleVO {
  level: number
  minExp: number
  name?: string | null
  icon?: string | null
}

export interface GrowthStatsVO {
  currentLevel: number
  currentExp: number
  nextLevelExp: number
  expToNextLevel: number
  dailyTasks: GrowthTaskVO[]
  onceTasks: GrowthTaskVO[]
  recentLogs: GrowthExpLogVO[]
  levelRules: LevelRuleVO[]
}

export interface GrowthServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
  /**
   * 已登录用户的 token（不带 "Bearer " 前缀）。
   * Cookie 鉴权改造后大多数情况不传——后端从 cookie 读 user。保留兼容非浏览器调用方。
   */
  token?: string
}

export interface ExperienceLogsRequest {
  page?: number
  size?: number
}

export interface PublicGrowthServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
  token?: string
}

export interface SignInCalendarRequest {
  year?: number
  month?: number
}

export async function fetchSignInCalendar(
  request: SignInCalendarRequest,
  options: GrowthServiceOptions
): Promise<SignInCalendarVO> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<SignInCalendarVO>(
      '/api/v1/growth/signin/calendar',
      buildOptions({
        apiBase: options.apiBase,
        token: options.token,
        query: { year: request.year, month: request.month }
      })
    ),
    'api.user.fetchSignInCalendar'
  )
}

export async function performSignIn(options: GrowthServiceOptions): Promise<SignInResultVO> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<SignInResultVO>(
      '/api/v1/growth/signin',
      buildOptions({ apiBase: options.apiBase, token: options.token, method: 'POST' })
    ),
    'api.user.performSignIn'
  )
}

export async function fetchGrowthStats(options: GrowthServiceOptions): Promise<GrowthStatsVO> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<GrowthStatsVO>(
      '/api/v1/growth/stats',
      buildOptions({ apiBase: options.apiBase, token: options.token, signal: options.signal })
    ),
    'api.user.fetchGrowthStats'
  )
}

export async function fetchLevelRules(options: PublicGrowthServiceOptions = {}): Promise<LevelRuleVO[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<LevelRuleVO[]>(
      '/api/v1/growth/levels',
      buildOptions({ apiBase: options.apiBase, token: options.token, signal: options.signal })
    ),
    'api.user.fetchLevelRules'
  )
}

export async function fetchExperienceLogs(
  request: ExperienceLogsRequest,
  options: GrowthServiceOptions = {}
): Promise<SpringPage<GrowthExpLogVO>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<SpringPage<GrowthExpLogVO>>(
      '/api/v1/growth/experience',
      buildOptions({
        apiBase: options.apiBase,
        token: options.token,
        signal: options.signal,
        query: { page: request.page, size: request.size }
      })
    ),
    'api.user.fetchExperienceLogs'
  )
}
