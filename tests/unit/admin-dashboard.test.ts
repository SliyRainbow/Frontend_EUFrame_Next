import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fetchAdminDashboardStats } from '../../app/features/admin/api/dashboard'

describe('admin dashboard', () => {
  it('loads the complete content-state snapshot from the admin API', async () => {
    const data = {
      totalUsers: 3424, totalContents: 1001, pendingReviews: 12,
      publishedContents: 800, rejectedContents: 64, draftContents: 100, archivedContents: 25
    }
    const fetcher = vi.fn().mockResolvedValue({ code: 200, data })

    await expect(fetchAdminDashboardStats({ apiBase: '/backend', fetcher })).resolves.toEqual(data)
    expect(fetcher).toHaveBeenCalledWith('/api/admin/dashboard/stats', expect.objectContaining({
      baseURL: '/backend', credentials: 'include'
    }))
  })

  it('renders operational panels instead of only three statistic cards', () => {
    const source = readFileSync(resolve(process.cwd(), 'app/pages/admin/index.vue'), 'utf8')
    expect(source).toContain('admin.dashboard.queue.title')
    expect(source).toContain('admin.dashboard.health.title')
    expect(source).toContain('admin.dashboard.users.title')
    expect(source).toContain('admin.dashboard.quick.title')
    expect(source.match(/<StatCard\b/g)).toHaveLength(4)
  })
})
