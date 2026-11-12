/**
 * 成长中心 + 签到服务层：对接 euframe-user 模块的 /api/growth/** 端点。
 *
 * 后端契约：
 *   GET  /api/growth/signin/calendar?year=&month=  -> Result<SignInCalendarVO>
 *   POST /api/growth/signin                        -> Result<SignInResultVO>
 *   GET  /api/growth/stats                         -> Result<GrowthStatsVO>
 *   GET  /api/growth/levels                        -> Result<LevelRuleVO[]>（公开）
 *
 * 设计说明：
 * - 仅做"传输 + 解包 + 类型映射"，业务态由 composables 层收口
 *   （签到 → useCheckIn，成长中心 → useGrowth）。
 * - 凭证由调用方传入：service 不读 localStorage / 不维护登录态；
 *   levels 是公开接口，token 可选。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'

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
  /**
   * 已登录用户的 token（不带 "Bearer " 前缀）。
   * Cookie 鉴权改造后大多数情况不传——后端从 cookie 读 user。保留兼容非浏览器调用方。
   */
  token?: string
}

export interface PublicGrowthServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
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
      '/api/growth/signin/calendar',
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
      '/api/growth/signin',
      buildOptions({ apiBase: options.apiBase, token: options.token, method: 'POST' })
    ),
    'api.user.performSignIn'
  )
}

export async function fetchGrowthStats(options: GrowthServiceOptions): Promise<GrowthStatsVO> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<GrowthStatsVO>(
      '/api/growth/stats',
      buildOptions({ apiBase: options.apiBase, token: options.token })
    ),
    'api.user.fetchGrowthStats'
  )
}

export async function fetchLevelRules(options: PublicGrowthServiceOptions = {}): Promise<LevelRuleVO[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<LevelRuleVO[]>(
      '/api/growth/levels',
      buildOptions({ apiBase: options.apiBase, token: options.token })
    ),
    'api.user.fetchLevelRules'
  )
}

/**
 * @deprecated 兼容旧调用：use Fetcher from services/http instead.
 * 保留是因为现有 useCheckIn 已经按这个名字导入。
 */
export type GrowthFetcher = Fetcher
