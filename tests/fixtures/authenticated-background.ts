import { apiProblem } from './api-problem'
import type { BrowserContext, Page } from '@playwright/test'
import type { SignInCalendarVO } from '../../app/features/user/api/growth'

/** Keep a mocked identity's unrelated background requests out of a live backend's auth session. */
export async function mockAuthenticatedBackground(
  target: BrowserContext | Page,
  ticketRequested: () => void = () => {},
  options: { homeRecommendations?: boolean } = {}
) {
  // A regular viewer has neither a merchant workspace nor forum moderation assignments.
  await target.route('**/api/v1/commerce/merchant/shop', route => route.request().method() === 'GET'
    ? route.fulfill({ json: { data: null } })
    : route.fallback())
  await target.route('**/api/v1/forum/moderation/scope', route => route.request().method() === 'GET'
    ? route.fulfill({ json: { data: { siteWide: false, boardSlugs: [] } } })
    : route.fallback())
  await target.route('**/api/v1/messages/conversations**', route => route.request().method() === 'GET'
    ? route.fulfill({ json: { data: [] } })
    : route.fallback())
  await target.route('**/api/v1/messages/unread**', route => route.request().method() === 'GET'
    ? route.fulfill({ json: { data: { total: 0 } } })
    : route.fallback())
  await target.route(/\/api\/v1\/messages\/notifications(?:\?.*)?$/, route => route.request().method() === 'GET'
    ? route.fulfill({ json: { data: { list: [], nextCursor: null, hasMore: false, unreadCount: 0 } } })
    : route.fallback())
  await target.route('**/api/v1/messages/notifications/unread**', route => route.request().method() === 'GET'
    ? route.fulfill({ json: { data: { total: 0 } } })
    : route.fallback())
  await target.route('**/api/v1/commerce/cart', route => route.request().method() === 'GET'
    ? route.fulfill({ json: { data: [] } })
    : route.fallback())
  await target.route('**/api/v1/me/theme', route => route.request().method() === 'GET'
    ? route.fulfill({ json: { data: null } })
    : route.fallback())
  await target.route('**/api/v1/recommendations/interests**', route => route.request().method() === 'GET'
    ? route.fulfill({ json: { data: { completed: true, selectedIds: [] } } })
    : route.fallback())
  // Navigation can prefetch the home feed. Category feeds remain the responsibility of each test.
  if (options.homeRecommendations !== false) {
    await target.route(/\/api\/v1\/recommendations(?:\?.*)?$/, (route) => {
      const request = route.request()
      const query = new URL(request.url()).searchParams
      if (request.method() !== 'GET' || query.has('type')) return route.fallback()
      return route.fulfill({ json: { data: {
        items: [], nextCursor: null, hasMore: false, size: Number(query.get('size') ?? 20), personalized: false, seed: null, reasons: []
      } } })
    })
  }
  await target.route('**/api/v1/auth/refresh', (route) => {
    const cookie = route.request().headers()['cookie'] ?? ''
    if (cookie.includes('euframe_session_hint=1')) {
      return route.fulfill({ json: { data: { refreshed: true } } })
    }
    return route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') })
  })
  // These UI contract tests do not own a real WS credential. A temporarily unavailable ticket
  // must leave the REST login usable; real sockets are exercised by the live presence/session suites.
  await target.route('**/api/v1/auth/socket/ticket', async (route) => {
    ticketRequested()
    await route.fulfill({ status: 503, contentType: 'application/problem+json', body: JSON.stringify(apiProblem(503, 'api.unavailable')) })
  })
  await target.route(/\/api\/v1\/growth\/signin\/calendar(?:\?.*)?$/, async (route) => {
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
  // Backoffice layout sidebar badge probes: keep mocked EDITOR/ADMIN tests isolated from any live backend on :8080.
  await target.route('**/api/v1/admin/dashboard/badges', route => route.request().method() === 'GET'
    ? route.fulfill({
        json: {
          data: {
            contentPending: 0,
            forumPending: 0,
            commentPending: 0,
            moderatorApplicationsPending: 0,
            merchantApplicationsPending: 0,
            productsPending: 0,
            afterSalesPending: 0,
            refundsPending: 0,
            withdrawalsPending: 0
          }
        }
      })
    : route.fallback())
  await target.route('**/api/v1/admin/reports/summary', route => route.request().method() === 'GET'
    ? route.fulfill({ json: { data: { openTotal: 0, openByTargetType: {} } } })
    : route.fallback())
}
