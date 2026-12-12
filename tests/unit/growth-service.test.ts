import { httpFailure } from '../fixtures/api-problem'
import {
  fetchExperienceLogs,
  fetchSignInCalendar,
  performSignIn,
  type SignInCalendarVO,
  type SignInResultVO
} from '../../app/features/user/api/growth'
import type { Fetcher } from '../../app/services/http'

function calendar(): SignInCalendarVO {
  return {
    year: 2026,
    month: 5,
    daysInMonth: 31,
    firstDayOfWeekMonday: 5,
    firstDayOfWeekSunday: 6,
    todayDay: 15,
    signedDays: [1, 2, 5, 12],
    signedToday: false,
    continueDays: 4,
    nextCycleDay: 5,
    nextRewardPoints: 30,
    nextRewardExp: 30,
    cycleRewards: []
  }
}

function result(): SignInResultVO {
  return {
    signInDate: '2026-05-15',
    cycleDay: 5,
    rewardPoints: 30,
    rewardExp: 30,
    continueDays: 5
  }
}

describe('growth service', () => {
  describe('fetchSignInCalendar', () => {
    it('attaches Authorization header and forwards year/month', async () => {
      const calls: Array<{ url: string; options: unknown }> = []
      const fetcher = vi.fn(async (url: string, options: unknown) => {
        calls.push({ url, options })
        return { data: calendar() }
      }) as unknown as Fetcher

      const data = await fetchSignInCalendar(
        { year: 2026, month: 5 },
        { fetcher, apiBase: 'http://localhost:8080', token: 'tok' }
      )

      expect(data.signedDays).toEqual([1, 2, 5, 12])
      expect(calls[0]).toEqual({
        url: '/api/v1/growth/signin/calendar',
        options: {
          retry: false,
          baseURL: 'http://localhost:8080',
          headers: { Authorization: 'Bearer tok' },
          query: { year: 2026, month: 5 },
          credentials: 'omit'
        }
      })
    })

    it('drops empty year/month and works without apiBase', async () => {
      const calls: Array<{ url: string; options: unknown }> = []
      const fetcher = vi.fn(async (url: string, options: unknown) => {
        calls.push({ url, options })
        return { data: calendar() }
      }) as unknown as Fetcher

      await fetchSignInCalendar({}, { fetcher, token: 'tok' })

      expect(calls[0]).toEqual({
        url: '/api/v1/growth/signin/calendar',
        options: { retry: false, headers: { Authorization: 'Bearer tok' }, query: {}, credentials: 'omit' }
      })
    })

    it('propagates an HTTP problem response', async () => {
      const fetcher = vi.fn(async () => (Promise.reject(httpFailure(401, "api.authentication_required", 'unauthenticated')))) as unknown as Fetcher
      await expect(
        fetchSignInCalendar({}, { fetcher, token: 'tok' })
      ).rejects.toThrow('unauthenticated')
    })
  })

  describe('performSignIn', () => {
    it('issues a POST with Authorization header and returns the result', async () => {
      const calls: Array<{ url: string; options: unknown }> = []
      const fetcher = vi.fn(async (url: string, options: unknown) => {
        calls.push({ url, options })
        return { data: result() }
      }) as unknown as Fetcher

      const data = await performSignIn({ fetcher, token: 'tok' })

      expect(data.continueDays).toBe(5)
      expect(calls[0]).toEqual({
        url: '/api/v1/growth/signin',
        options: { retry: false, method: 'POST', headers: { Authorization: 'Bearer tok', 'X-EUFrame-CSRF': '1' }, credentials: 'omit' }
      })
    })

    it('propagates business error message', async () => {
      const fetcher = vi.fn(async () => (Promise.reject(httpFailure(400, "api.invalid_request", '今日已签到')))) as unknown as Fetcher
      await expect(performSignIn({ fetcher, token: 'tok' })).rejects.toThrow('今日已签到')
    })
  })

  describe('fetchExperienceLogs', () => {
    it('forwards page and size to /api/v1/growth/experience-logs', async () => {
      const calls: Array<{ url: string; options: unknown }> = []
      const fetcher = vi.fn(async (url: string, options: unknown) => {
        calls.push({ url, options })
        return {
          data: {
            content: [{ description: '每日签到', changeExp: 5, createTime: '2026-12-08 09:00' }],
            totalElements: 1,
            totalPages: 1,
            number: 0,
            size: 10
          }
        }
      }) as unknown as Fetcher

      const page = await fetchExperienceLogs({ page: 2, size: 10 }, { fetcher, token: 'tok' })
      expect(page.content).toHaveLength(1)
      expect(calls[0]).toEqual({
        url: '/api/v1/growth/experience-logs',
        options: {
          retry: false,
          headers: { Authorization: 'Bearer tok' },
          query: { page: 2, size: 10 },
          credentials: 'omit'
        }
      })
    })
  })
})
