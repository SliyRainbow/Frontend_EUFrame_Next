import { apiProblem } from './api-problem'
import type { BrowserContext, Page } from '@playwright/test'
import type { SignInCalendarVO } from '../../app/features/user/api/growth'

/** Keep a mocked identity's unrelated background requests out of a live backend's auth session. */
export async function mockAuthenticatedBackground(target: BrowserContext | Page, ticketRequested: () => void = () => {}) {
  // A regular viewer has neither a merchant workspace nor forum moderation assignments.
  await target.route('**/api/v1/commerce/merchant/shop', route => route.request().method() === 'GET'
    ? route.fulfill({ json: { data: null } }) : route.fallback())
  await target.route('**/api/v1/forum/moderation/scope', route => route.request().method() === 'GET'
    ? route.fulfill({ json: { data: { siteWide: false, boardSlugs: [] } } }) : route.fallback())
  await target.route('**/api/v1/messages/conversations**', route => route.request().method() === 'GET'
    ? route.fulfill({ json: { data: { items: [], hasMore: false, nextCursor: null } } }) : route.fallback())
  // These UI contract tests do not own a real WS credential. A temporarily unavailable ticket
  // must leave the REST login usable; real sockets are exercised by the live presence/session suites.
  await target.route('**/api/v1/auth/socket/ticket', async route => {
    ticketRequested()
    await route.fulfill({ status: 503, contentType: 'application/problem+json', body: JSON.stringify(apiProblem(503, "api.unavailable")) })
  })
  await target.route(/\/api\/v1\/growth\/signin\/calendar(?:\?.*)?$/, async route => {
    const query = new URL(route.request().url()).searchParams
    const now = new Date()
    const year = Number(query.get('year') ?? now.getFullYear())
    const month = Number(query.get('month') ?? now.getMonth() + 1)
    const calendar: SignInCalendarVO = {
      year, month, daysInMonth: new Date(year, month, 0).getDate(), firstDayOfWeekMonday: 1, firstDayOfWeekSunday: 2,
      todayDay: 0, signedDays: [], signedToday: false, continueDays: 0, nextCycleDay: 1,
      nextRewardPoints: 0, nextRewardExp: 0, cycleRewards: []
    }
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: calendar }) })
  })
}
