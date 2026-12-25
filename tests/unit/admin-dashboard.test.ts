import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fetchAdminDashboardBadges, fetchAdminDashboardStats } from '../../app/features/system/api/adminDashboard'

describe('admin dashboard', () => {
  it('loads the complete content-state snapshot and aggregated badges from the admin API', async () => {
    const data = {
      totalUsers: 3424, totalContents: 1001, pendingReviews: 12,
      publishedContents: 800, rejectedContents: 64, draftContents: 100, archivedContents: 25
    }
    const fetcher = vi.fn().mockResolvedValue({ data })

    await expect(fetchAdminDashboardStats({ apiBase: '/backend', fetcher })).resolves.toEqual(data)
    expect(fetcher).toHaveBeenCalledWith('/api/v1/admin/dashboard/stats', expect.objectContaining({
      baseURL: '/backend', credentials: 'include'
    }))

    const badgeData = {
      content: 3, forumTopics: 2, comments: 1, openReports: 4,
      moderatorApplications: 1, merchantApplications: 0, products: 2,
      afterSales: 1, refunds: 0, withdrawals: 2
    }
    const badgeFetcher = vi.fn().mockResolvedValue({ data: badgeData })
    await expect(fetchAdminDashboardBadges({ apiBase: '/backend', fetcher: badgeFetcher })).resolves.toEqual(badgeData)
    expect(badgeFetcher).toHaveBeenCalledWith('/api/v1/admin/dashboard/badges', expect.objectContaining({
      baseURL: '/backend', credentials: 'include'
    }))
  })

  it('renders operational panels instead of only three statistic cards', () => {
    const pageSource = readFileSync(resolve(process.cwd(), 'app/pages/admin/index.vue'), 'utf8')
    expect(pageSource).toContain('<AdminDashboardPanel')

    const panelSource = readFileSync(resolve(process.cwd(), 'app/components/admin/dashboard/AdminDashboardPanel.vue'), 'utf8')
    expect(panelSource).toContain('admin.dashboard.queue.title')
    expect(panelSource).toContain('admin.dashboard.health.title')
    expect(panelSource).toContain('admin.dashboard.users.title')
    expect(panelSource).toContain('admin.dashboard.quick.title')
    expect(panelSource.match(/<StatCard\b/g)).toHaveLength(4)
  })
})
