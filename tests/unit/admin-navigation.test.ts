import { describe, expect, it } from 'vitest'
import { adminNavigationGroups, navigationGroupsForAdmin } from '../../app/config/admin-navigation'

function flatRoutes(groups: typeof adminNavigationGroups) {
  return groups.flatMap(group => group.items.map(item => String(item.to)))
}

describe('navigationGroupsForAdmin', () => {
  it('管理员看到全部导航组与条目', () => {
    const groups = navigationGroupsForAdmin(true)

    expect(groups).toHaveLength(adminNavigationGroups.length)
    expect(flatRoutes(groups)).toEqual(flatRoutes(adminNavigationGroups))
  })

  it('审核员保留日常工作入口，含后端已授权的举报中心', () => {
    const routes = flatRoutes(navigationGroupsForAdmin(false))

    expect(routes).toContain('/admin')
    expect(routes).toContain('/admin/users')
    expect(routes).toContain('/admin/content')
    expect(routes).toContain('/admin/content/taxonomy')
    expect(routes).toContain('/admin/forum')
    expect(routes).toContain('/admin/reports')
    expect(routes).toContain('/admin/system/announcement')
  })

  it('审核员看不到仅 ADMIN 的入口', () => {
    const groups = navigationGroupsForAdmin(false)
    const routes = flatRoutes(groups)

    expect(routes).not.toContain('/admin/growth')
    expect(routes).not.toContain('/admin/system/storage')
    expect(routes).not.toContain('/admin/system/mail')
    expect(groups.every(group => group.items.length > 0)).toBe(true)
  })
})
