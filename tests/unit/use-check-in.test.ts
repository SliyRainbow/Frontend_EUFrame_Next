import { createPinia, setActivePinia } from 'pinia'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useCheckIn } from '../../app/composables/user/useCheckIn'
import type { GrowthFetcher, SignInCalendarVO, SignInResultVO } from '../../app/features/user/api/growth'

function calendar(overrides: Partial<SignInCalendarVO> = {}): SignInCalendarVO {
  const today = new Date()
  return {
    year: today.getFullYear(),
    month: today.getMonth() + 1,
    daysInMonth: 31,
    firstDayOfWeekMonday: 1,
    firstDayOfWeekSunday: 1,
    todayDay: today.getDate(),
    signedDays: [],
    signedToday: false,
    continueDays: 0,
    nextCycleDay: 1,
    nextRewardPoints: 5,
    nextRewardExp: 5,
    cycleRewards: [],
    ...overrides
  }
}

function makeSignInResult(): SignInResultVO {
  const today = new Date().toISOString().slice(0, 10)
  return {
    signInDate: today,
    cycleDay: 1,
    rewardPoints: 5,
    rewardExp: 5,
    continueDays: 1
  }
}

function setSession(token: string | null, userId = '1') {
  const session = useAuthSession() as unknown as {
    authToken: { value: string | null }
    currentUser: { value: unknown }
  }
  session.authToken.value = token
  session.currentUser.value = token
    ? { id: userId, nickname: 'demo', email: '', avatarGradient: 'g', avatarUrl: '', username: 'demo', role: 'USER' }
    : null
}

function fetcherFor(payload: unknown): GrowthFetcher {
  const fetcher: GrowthFetcher = vi.fn(async () => payload as never) as unknown as GrowthFetcher
  return fetcher
}

describe('useCheckIn', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    setSession(null)
  })

  afterEach(() => {
    setSession(null)
  })

  it('does not call backend while signed out', async () => {
    const fetcher = fetcherFor({ code: 200, data: calendar() })
    const { calendar: state, loadCalendar } = useCheckIn({ fetcher })
    await loadCalendar()
    expect(fetcher).not.toHaveBeenCalled()
    expect(state.value).toBeNull()
  })

  it('loads calendar on demand once signed in', async () => {
    const fetcher = fetcherFor({ code: 200, data: calendar({ continueDays: 4 }) })
    setSession('tok')
    const { calendar: state, loadCalendar } = useCheckIn({ fetcher })
    await loadCalendar()
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(state.value?.continueDays).toBe(4)
  })

  it('deduplicates calendar readiness across multiple consumers', async () => {
    const fetcher = fetcherFor({ code: 200, data: calendar({ continueDays: 2 }) })
    setSession('tok')
    const first = useCheckIn({ fetcher })
    const second = useCheckIn()

    await Promise.all([first.ensureReady(), second.ensureReady()])

    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(first.calendar.value).toBe(second.calendar.value)
    expect(first.initializedUserId.value).toBe('1')
  })

  it('resets old calendar when the account changes', async () => {
    let payload = calendar({ continueDays: 3 })
    const fetcher: GrowthFetcher = vi.fn(async () => ({ code: 200, data: payload }) as never) as unknown as GrowthFetcher
    setSession('tok-a')
    const checkIn = useCheckIn({ fetcher })
    await checkIn.ensureReady()
    expect(checkIn.calendar.value?.continueDays).toBe(3)

    setSession(null)
    checkIn.clearCalendar()
    payload = calendar({ continueDays: 8 })
    setSession('tok-b', '2')
    await checkIn.ensureReady()

    expect(checkIn.initializedUserId.value).toBe('2')
    expect(checkIn.calendar.value?.continueDays).toBe(8)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('optimistically marks today as signed after signIn', async () => {
    let nextResponse: unknown = { code: 200, data: calendar({ continueDays: 0, signedDays: [] }) }
    const fetcher: GrowthFetcher = vi.fn(async () => nextResponse as never) as unknown as GrowthFetcher

    setSession('tok')
    const { calendar: state, loadCalendar, signIn } = useCheckIn({ fetcher })
    await loadCalendar()

    nextResponse = { code: 200, data: makeSignInResult() }
    await signIn()

    expect(state.value?.signedToday).toBe(true)
    expect(state.value?.continueDays).toBe(1)
    expect(state.value?.signedDays).toContain(new Date().getDate())
  })

  it('throws when signIn called without auth', async () => {
    const fetcher: GrowthFetcher = vi.fn() as unknown as GrowthFetcher
    const { signIn } = useCheckIn({ fetcher })
    await expect(signIn()).rejects.toThrow('未登录')
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('clears state when consumer calls clearCalendar', async () => {
    const fetcher = fetcherFor({ code: 200, data: calendar({ continueDays: 7 }) })
    setSession('tok')
    const { calendar: state, loadCalendar, clearCalendar } = useCheckIn({ fetcher })
    await loadCalendar()
    expect(state.value?.continueDays).toBe(7)

    clearCalendar()
    expect(state.value).toBeNull()
  })
})
