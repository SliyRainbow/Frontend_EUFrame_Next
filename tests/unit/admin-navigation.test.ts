import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  adminNavigationGroups,
  adminNavigationPages,
  navigationGroupsForAdmin,
  resolveAdminBreadcrumbs
} from '../../app/config/adminNavigation'
import { adminSettingsCatalog } from '../../app/config/adminSettingsCatalog'
import zhCNBase from '../../app/i18n/locales/zh-CN'
import zhCNAdmin from '../../app/i18n/locales/zh-CN/admin'
import enUSBase from '../../app/i18n/locales/en-US'
import enUSAdmin from '../../app/i18n/locales/en-US/admin'

const zhCN = { ...zhCNBase, ...zhCNAdmin }
const enUS = { ...enUSBase, ...enUSAdmin }

function cleanPath(to: string): string {
  return to.split(/[?#]/)[0] ?? to
}

function pageRoutes(groups: typeof adminNavigationGroups) {
  return adminNavigationPages(groups).map(page => cleanPath(page.to))
}

describe('navigationGroupsForAdmin', () => {
  it('管理员看到全部六大高内聚业务域导航组', () => {
    expect(navigationGroupsForAdmin(true)).toBe(adminNavigationGroups)
    expect(adminNavigationGroups.map(group => group.key)).toEqual([
      'admin-overview',
      'admin-content',
      'admin-governance',
      'admin-operations',
      'admin-commerce',
      'admin-system'
    ])
  })

  it('按高内聚领域树各归其位：作品/论坛/文档各自收纳专属分类与治理子项，彻底废除跨业务杂物间菜单', () => {
    const keys = (groupKey: string) => adminNavigationGroups.find(group => group.key === groupKey)!.items.map(item => item.key)
    expect(keys('admin-content')).toEqual([
      'admin-works',
      'admin-forum',
      'admin-documentation',
      'admin-comments'
    ])
    expect(keys('admin-governance')).toEqual([
      'admin-users',
      'admin-reports'
    ])
    expect(keys('admin-operations')).toEqual([
      'admin-hero-picks',
      'admin-recommendation-metrics',
      'admin-platform-incentives'
    ])
    expect(keys('admin-commerce')).toEqual(['admin-commerce-supply', 'admin-commerce-finance'])
    expect(keys('admin-system')).toEqual(['admin-system-center'])

    const content = adminNavigationGroups
      .find(group => group.key === 'admin-content')!
      .items.find(item => item.key === 'admin-works')!
    expect(content.children!.map(child => child.key)).toEqual([
      'admin-content-list',
      'admin-content-taxonomy',
      'admin-content-tags'
    ])

    const forum = adminNavigationGroups
      .find(group => group.key === 'admin-content')!
      .items.find(item => item.key === 'admin-forum')!
    expect(forum.children!.map(child => child.key)).toEqual([
      'admin-forum-topics',
      'admin-forum-boards',
      'admin-forum-tags',
      'admin-moderator-applications'
    ])

    const docs = adminNavigationGroups
      .find(group => group.key === 'admin-content')!
      .items.find(item => item.key === 'admin-documentation')!
    expect(docs.children!.map(child => child.key)).toEqual([
      'admin-document-list',
      'admin-document-categories'
    ])

    const supply = adminNavigationGroups
      .find(group => group.key === 'admin-commerce')!
      .items.find(item => item.key === 'admin-commerce-supply')!
    expect(supply.children!.map(child => child.key)).toEqual([
      'admin-merchant-applications',
      'admin-merchants',
      'admin-products',
      'admin-product-categories'
    ])
    expect(zhCN.admin.nav.items.forum).toBe('帖子管理')
    expect(zhCN.admin.nav.items.documentation).toBe('用户文档')
  })

  it('顶栏命令搜索候选集覆盖全部规范子菜单与系统设置项，且零旧重定向残留、路径唯一去重', () => {
    const routes = pageRoutes(adminNavigationGroups)

    expect(routes).toContain('/admin/system')
    expect(routes).toContain('/admin/forum/boards')
    expect(routes).toContain('/admin/forum/tags')
    expect(routes).toContain('/admin/forum/moderators')
    expect(routes).toContain('/admin/operations/curation')
    expect(routes).toContain('/admin/operations/discovery')
    expect(routes).toContain('/admin/operations/growth')
    expect(routes).toContain('/admin/operations/decorations')
    expect(routes).toContain('/admin/operations/pass-plans')
    expect(routes).not.toContain('/admin/moderation')
    expect(routes).not.toContain('/admin/commerce/evaluations')
    expect(routes).not.toContain('/admin/content/taxonomy-dimensions')
    for (const entry of adminSettingsCatalog) expect(routes).toContain(entry.route)
    expect(new Set(routes).size).toBe(routes.length)
  })

  it('审核员看到完整的内容社区、风控与运营编排入口（含论坛版块），但子菜单自动过滤管理员专属的版主申请', () => {
    const editorGroups = navigationGroupsForAdmin(false)
    expect(editorGroups.find(group => group.key === 'admin-governance')!.items.map(item => item.key)).toEqual([
      'admin-users',
      'admin-reports'
    ])

    const editorForum = editorGroups
      .find(group => group.key === 'admin-content')!
      .items.find(item => item.key === 'admin-forum')!
    expect(editorForum.children!.map(child => child.key)).toEqual([
      'admin-forum-topics',
      'admin-forum-boards',
      'admin-forum-tags'
    ])

    const routes = pageRoutes(editorGroups)
    expect(routes).toEqual([
      '/admin',
      '/admin/content',
      '/admin/content/taxonomy',
      '/admin/content/tags',
      '/admin/forum',
      '/admin/forum/boards',
      '/admin/forum/tags',
      '/admin/content/documents',
      '/admin/content/document-categories',
      '/admin/comments',
      '/admin/users',
      '/admin/reports',
      '/admin/operations/curation',
      '/admin/operations/discovery',
      '/admin/system/announcement'
    ])
  })

  it('审核员看不到版主申请、商城经营、成长与权益及全局系统设置，且不留空分组', () => {
    const groups = navigationGroupsForAdmin(false)
    const routes = pageRoutes(groups)

    for (const restricted of [
      '/admin/forum/moderators',
      '/admin/operations/growth',
      '/admin/operations/decorations',
      '/admin/operations/pass-plans',
      '/admin/commerce/merchant-applications',
      '/admin/commerce/merchants',
      '/admin/commerce/products',
      '/admin/commerce/categories',
      '/admin/commerce/orders',
      '/admin/commerce/after-sales',
      '/admin/commerce/refunds',
      '/admin/commerce/withdrawals',
      '/admin/system'
    ]) {
      expect(routes).not.toContain(restricted)
    }
    expect(groups.map(group => group.key)).not.toContain('admin-commerce')
    expect(groups.map(group => group.key)).not.toContain('admin-system')
    expect(groups.every(group => group.items.length > 0)).toBe(true)
  })
})

describe('admin navigation targets & breadcrumbs', () => {
  function pageExists(route: string): boolean {
    const normalized = cleanPath(route)
    if (normalized.startsWith('/admin/system/') && normalized !== '/admin/system') {
      return existsSync(join(process.cwd(), 'app/pages/admin/system/[section].vue'))
    }
    const base = join(process.cwd(), 'app/pages', normalized)
    return existsSync(`${base}.vue`) || existsSync(join(base, 'index.vue'))
  }

  function message(source: Record<string, unknown>, path: string): unknown {
    return path.split('.').reduce<unknown>((current, segment) =>
      current && typeof current === 'object' ? (current as Record<string, unknown>)[segment] : undefined, source)
  }

  it('全部导航项与子菜单均对应真实路由页面并具备双语文案', () => {
    for (const group of adminNavigationGroups) {
      expect(message(zhCN, group.labelKey), group.labelKey).toEqual(expect.any(String))
      expect(message(enUS, group.labelKey), group.labelKey).toEqual(expect.any(String))
      for (const item of group.items) {
        expect(message(zhCN, item.labelKey), item.labelKey).toEqual(expect.any(String))
        expect(message(enUS, item.labelKey), item.labelKey).toEqual(expect.any(String))
        expect(pageExists(item.to), item.to).toBe(true)
        for (const child of item.children ?? []) {
          expect(message(zhCN, child.labelKey!), child.labelKey).toEqual(expect.any(String))
          expect(message(enUS, child.labelKey!), child.labelKey).toEqual(expect.any(String))
          expect(pageExists(child.to), child.to).toBe(true)
        }
      }
    }
  })

  it('动态解析后台各层级路由的顶栏三级面包屑路径（含文档编辑、用户详情、社区子路由与系统设置）', () => {
    expect(resolveAdminBreadcrumbs('/admin', true).map(item => item.key)).toEqual([
      'admin-overview',
      'admin-dashboard'
    ])
    expect(resolveAdminBreadcrumbs('/admin/forum', false).map(item => item.key)).toEqual([
      'admin-content',
      'admin-forum',
      'admin-forum-topics'
    ])
    expect(resolveAdminBreadcrumbs('/admin/forum/boards', false).map(item => item.key)).toEqual([
      'admin-content',
      'admin-forum',
      'admin-forum-boards'
    ])
    expect(resolveAdminBreadcrumbs('/admin/forum/tags', false).map(item => item.key)).toEqual([
      'admin-content',
      'admin-forum',
      'admin-forum-tags'
    ])
    expect(resolveAdminBreadcrumbs('/admin/forum/moderators', true).map(item => item.key)).toEqual([
      'admin-content',
      'admin-forum',
      'admin-moderator-applications'
    ])
    expect(resolveAdminBreadcrumbs('/admin/content/documents/12', false).map(item => item.key)).toEqual([
      'admin-content',
      'admin-documentation',
      'admin-document-editor'
    ])
    expect(resolveAdminBreadcrumbs('/admin/users/42', true).map(item => item.key)).toEqual([
      'admin-governance',
      'admin-users',
      'admin-user-detail'
    ])
    expect(resolveAdminBreadcrumbs('/admin/commerce/withdrawals', true).map(item => item.key)).toEqual([
      'admin-commerce',
      'admin-commerce-finance',
      'admin-withdrawals'
    ])
    expect(resolveAdminBreadcrumbs('/admin/system', true).map(item => item.key)).toEqual([
      'admin-system'
    ])
    expect(resolveAdminBreadcrumbs('/admin/system/mail', true).map(item => item.key)).toEqual([
      'admin-system',
      'admin-setting-mail'
    ])

    // 所有导航节点 Key 与任意路由解析出的顶栏面包屑段 Key 均全局唯一，杜绝 Vue v-for Duplicate keys 警告
    const allNavKeys: string[] = []
    for (const group of adminNavigationGroups) {
      allNavKeys.push(group.key)
      for (const item of group.items) {
        allNavKeys.push(item.key)
        for (const child of item.children ?? []) {
          allNavKeys.push(child.key)
        }
      }
    }
    expect(new Set(allNavKeys).size).toBe(allNavKeys.length)

    for (const route of pageRoutes(adminNavigationGroups)) {
      const crumbKeys = resolveAdminBreadcrumbs(route, true).map(item => item.key)
      expect(new Set(crumbKeys).size, `breadcrumb keys for ${route}`).toBe(crumbKeys.length)
    }
  })
})
