import type { NavigationChild, NavigationGroup, NavigationItem } from '../types/layout'
import { adminSettingsCatalog, canEditAdminSetting, resolveAdminSettingsEntry } from './adminSettingsCatalog'

/** 管理后台侧栏各待办队列的取数键；由 `useAdminNavBadges` 汇总后统一注入 `AppShell`。 */
export const ADMIN_MODERATION_BADGE_KEY = 'admin-moderation-pending'
export const ADMIN_CONTENT_BADGE_KEY = 'admin-content-pending'
export const ADMIN_FORUM_BADGE_KEY = 'admin-forum-pending'
export const ADMIN_FORUM_TOPICS_BADGE_KEY = 'admin-forum-topics-pending'
export const ADMIN_COMMENTS_BADGE_KEY = 'admin-comments-pending'
export const ADMIN_MODERATOR_APPLICATIONS_BADGE_KEY = 'admin-moderator-applications-pending'
export const ADMIN_REPORTS_BADGE_KEY = 'admin-reports-open'
export const ADMIN_COMMERCE_SUPPLY_BADGE_KEY = 'admin-commerce-supply-pending'
export const ADMIN_COMMERCE_FINANCE_BADGE_KEY = 'admin-commerce-finance-pending'
export const ADMIN_MERCHANT_APPLICATIONS_BADGE_KEY = 'admin-merchant-applications-pending'
export const ADMIN_PRODUCTS_BADGE_KEY = 'admin-products-pending'
export const ADMIN_AFTER_SALES_BADGE_KEY = 'admin-after-sales-escalated'
export const ADMIN_REFUNDS_BADGE_KEY = 'admin-refunds-unknown'
export const ADMIN_WITHDRAWALS_BADGE_KEY = 'admin-withdrawals-requested'

/**
 * 菜单受众级别：
 * - `editor`：审核员与管理员均可见（对应后端 `hasRole('EDITOR')` 放行的治理与内容运营能力）；
 * - `administrator`：仅管理员可见（涉及版主授权、资金结算、店铺与平台自营定价、全局基础设施配置）。
 */
export type AdminAudience = 'editor' | 'administrator'

export interface AdminNavigationChild extends NavigationChild {
  audience?: AdminAudience
}

export interface AdminNavigationItem extends NavigationItem {
  audience: AdminAudience
  children?: AdminNavigationChild[]
}

export interface AdminNavigationGroup extends NavigationGroup {
  items: AdminNavigationItem[]
}

export interface AdminBreadcrumbSegment {
  key: string
  labelKey: string
  to?: string
}

export interface AdminCommandPageEntry {
  key: string
  to: string
  labelKey: string
  icon: string
  groupKey: string
  groupLabelKey: string
  parentLabelKey?: string
}

const settingsById = Object.fromEntries(adminSettingsCatalog.map(entry => [entry.id, entry]))

function cleanPath(to: string): string {
  return to.split(/[?#]/)[0] ?? to
}

/**
 * 按领域高内聚组织的六大后台导航组（对标主流多业态 CMS 架构，每个业务模块自带列表与下属分类结构）：
 * 1. 工作台：仪表盘（全站待办实时分流与核心指标）
 * 2. 内容与社区：作品管理（作品列表 / 作品分类 / 标签与同义词）、社区论坛（帖子管理 / 论坛版块 / 话题与标签 / 版主申请）、用户文档（文档列表 / 文档分类）、评论管理（页内切换作品评论 / 帖子评论 / 商品评价）
 * 3. 用户与风控：用户管理、举报中心
 * 4. 运营与激励：精选编排、推荐与搜索、成长与权益（成长体系 / 装扮商城 / 通行证套餐）
 * 5. 商城与资金：商户与商品（商户入驻 / 店铺管理 / 商品管理 / 商品分类）、交易与资金（订单总览 / 售后裁定 / 退款核对 / 提现打款）
 * 6. 系统设置：单一总入口，承载全部 15 项可检索全局配置
 */
export const adminNavigationGroups: AdminNavigationGroup[] = [
  {
    key: 'admin-overview',
    labelKey: 'admin.nav.groups.overview',
    items: [
      {
        key: 'admin-dashboard',
        to: '/admin',
        icon: 'i-lucide-layout-dashboard',
        labelKey: 'admin.nav.items.dashboard',
        audience: 'editor'
      }
    ]
  },
  {
    key: 'admin-content',
    labelKey: 'admin.nav.groups.content',
    items: [
      {
        key: 'admin-works',
        to: '/admin/content',
        icon: 'i-lucide-library-big',
        labelKey: 'admin.nav.items.content',
        audience: 'editor',
        badgeKey: ADMIN_CONTENT_BADGE_KEY,
        children: [
          {
            key: 'admin-content-list',
            to: '/admin/content',
            labelKey: 'admin.nav.items.contentList',
            badgeKey: ADMIN_CONTENT_BADGE_KEY
          },
          {
            key: 'admin-content-taxonomy',
            to: '/admin/content/taxonomy',
            labelKey: 'admin.nav.items.taxonomy'
          },
          {
            key: 'admin-content-tags',
            to: '/admin/content/tags',
            labelKey: 'admin.nav.items.contentTags'
          }
        ]
      },
      {
        key: 'admin-forum',
        to: '/admin/forum',
        icon: 'i-lucide-messages-square',
        labelKey: 'admin.nav.items.communityForum',
        audience: 'editor',
        badgeKey: ADMIN_FORUM_BADGE_KEY,
        children: [
          {
            key: 'admin-forum-topics',
            to: '/admin/forum',
            labelKey: 'admin.nav.items.forumTopics',
            badgeKey: ADMIN_FORUM_TOPICS_BADGE_KEY
          },
          {
            key: 'admin-forum-boards',
            to: '/admin/forum/boards',
            labelKey: 'admin.nav.items.forumBoards'
          },
          {
            key: 'admin-forum-tags',
            to: '/admin/forum/tags',
            labelKey: 'admin.nav.items.forumTags'
          },
          {
            key: 'admin-moderator-applications',
            to: '/admin/forum/moderators',
            labelKey: 'admin.nav.items.moderatorApplications',
            audience: 'administrator',
            badgeKey: ADMIN_MODERATOR_APPLICATIONS_BADGE_KEY
          }
        ]
      },
      {
        key: 'admin-documentation',
        to: '/admin/content/documents',
        icon: 'i-lucide-book-open-text',
        labelKey: 'admin.nav.items.documentation',
        audience: 'editor',
        children: [
          {
            key: 'admin-document-list',
            to: '/admin/content/documents',
            labelKey: 'admin.nav.items.documentList'
          },
          {
            key: 'admin-document-categories',
            to: '/admin/content/document-categories',
            labelKey: 'admin.nav.items.documentCategories'
          }
        ]
      },
      {
        key: 'admin-comments',
        to: '/admin/comments',
        icon: 'i-lucide-message-square-text',
        labelKey: 'admin.nav.items.comments',
        audience: 'editor',
        badgeKey: ADMIN_COMMENTS_BADGE_KEY
      }
    ]
  },
  {
    key: 'admin-governance',
    labelKey: 'admin.nav.groups.governance',
    items: [
      {
        key: 'admin-users',
        to: '/admin/users',
        icon: 'i-lucide-users',
        labelKey: 'admin.nav.items.users',
        audience: 'editor'
      },
      {
        key: 'admin-reports',
        to: '/admin/reports',
        icon: 'i-lucide-flag',
        labelKey: 'admin.nav.items.reports',
        audience: 'editor',
        badgeKey: ADMIN_REPORTS_BADGE_KEY
      }
    ]
  },
  {
    key: 'admin-operations',
    labelKey: 'admin.nav.groups.operations',
    items: [
      {
        key: 'admin-hero-picks',
        to: '/admin/operations/curation',
        icon: 'i-lucide-gallery-horizontal-end',
        labelKey: 'admin.nav.items.heroPicks',
        audience: 'editor'
      },
      {
        key: 'admin-recommendation-metrics',
        to: '/admin/operations/discovery',
        icon: 'i-lucide-chart-column',
        labelKey: 'admin.nav.items.recommendationMetrics',
        audience: 'editor'
      },
      {
        key: 'admin-platform-incentives',
        to: '/admin/operations/growth',
        icon: 'i-lucide-sparkles',
        labelKey: 'admin.nav.items.platformIncentives',
        audience: 'administrator',
        children: [
          { key: 'admin-growth', to: '/admin/operations/growth', labelKey: 'admin.nav.items.growth' },
          { key: 'admin-decorations', to: '/admin/operations/decorations', labelKey: 'admin.nav.items.decorations' },
          { key: 'admin-content-pass-plans', to: '/admin/operations/pass-plans', labelKey: 'admin.nav.items.contentPassPlans' }
        ]
      }
    ]
  },
  {
    key: 'admin-commerce',
    labelKey: 'admin.nav.groups.commerce',
    items: [
      {
        key: 'admin-commerce-supply',
        to: '/admin/commerce/merchant-applications',
        icon: 'i-lucide-store',
        labelKey: 'admin.nav.items.commerceSupply',
        audience: 'administrator',
        badgeKey: ADMIN_COMMERCE_SUPPLY_BADGE_KEY,
        children: [
          {
            key: 'admin-merchant-applications',
            to: '/admin/commerce/merchant-applications',
            labelKey: 'admin.nav.items.merchantApplications',
            badgeKey: ADMIN_MERCHANT_APPLICATIONS_BADGE_KEY
          },
          { key: 'admin-merchants', to: '/admin/commerce/merchants', labelKey: 'admin.nav.items.merchants' },
          {
            key: 'admin-products',
            to: '/admin/commerce/products',
            labelKey: 'admin.nav.items.products',
            badgeKey: ADMIN_PRODUCTS_BADGE_KEY
          },
          { key: 'admin-product-categories', to: '/admin/commerce/categories', labelKey: 'admin.nav.items.productCategories' }
        ]
      },
      {
        key: 'admin-commerce-finance',
        to: '/admin/commerce/orders',
        icon: 'i-lucide-landmark',
        labelKey: 'admin.nav.items.commerceFinance',
        audience: 'administrator',
        badgeKey: ADMIN_COMMERCE_FINANCE_BADGE_KEY,
        children: [
          { key: 'admin-orders', to: '/admin/commerce/orders', labelKey: 'admin.nav.items.orders' },
          {
            key: 'admin-after-sales',
            to: '/admin/commerce/after-sales',
            labelKey: 'admin.nav.items.afterSales',
            badgeKey: ADMIN_AFTER_SALES_BADGE_KEY
          },
          {
            key: 'admin-refunds',
            to: '/admin/commerce/refunds',
            labelKey: 'admin.nav.items.refunds',
            badgeKey: ADMIN_REFUNDS_BADGE_KEY
          },
          {
            key: 'admin-withdrawals',
            to: '/admin/commerce/withdrawals',
            labelKey: 'admin.nav.items.withdrawals',
            badgeKey: ADMIN_WITHDRAWALS_BADGE_KEY
          }
        ]
      }
    ]
  },
  {
    key: 'admin-system',
    labelKey: 'admin.nav.groups.system',
    items: [
      {
        key: 'admin-system-center',
        to: '/admin/system',
        icon: 'i-lucide-settings',
        labelKey: 'admin.nav.items.systemSettings',
        audience: 'administrator'
      }
    ]
  }
]

export function navigationGroupsForAdmin(isAdministrator: boolean): AdminNavigationGroup[] {
  if (isAdministrator) return adminNavigationGroups
  return adminNavigationGroups
    .map(group => ({
      ...group,
      items: group.items
        .filter(item => item.audience === 'editor')
        .map(item => item.children
          ? { ...item, children: item.children.filter(child => !child.audience || child.audience === 'editor') }
          : item)
    }))
    .filter(group => group.items.length > 0)
}

/**
 * 后台 `Ctrl+K` 命令检索候选页：展平当前可见的一级与二级导航入口；
 * - 管理员包含「系统设置」总入口时，自动将全部 15 个配置页并入检索索引；
 * - 审核员自动补充后端放行其访问的「全站公告」快捷检索项。
 */
export function adminNavigationPages(groups: AdminNavigationGroup[]): AdminCommandPageEntry[] {
  const hasSystemCenter = groups.some(group => group.items.some(item => item.key === 'admin-system-center'))
  const pages = groups.flatMap(group => group.items.flatMap((item): AdminCommandPageEntry[] => {
    if (item.children?.length) {
      return item.children
        .filter((child): child is AdminNavigationChild & { labelKey: string } => Boolean(child.labelKey))
        .map((child) => {
          const settingId = child.key.startsWith('admin-setting-') ? child.key.slice('admin-setting-'.length) : ''
          return {
            key: child.key,
            to: child.to,
            labelKey: child.labelKey,
            icon: settingsById[settingId]?.icon ?? item.icon,
            groupKey: group.key,
            groupLabelKey: group.labelKey,
            parentLabelKey: item.labelKey
          }
        })
    }
    return [{
      key: item.key,
      to: item.to,
      labelKey: item.labelKey,
      icon: item.icon,
      groupKey: group.key,
      groupLabelKey: group.labelKey
    }]
  }))

  if (hasSystemCenter) {
    for (const entry of adminSettingsCatalog) {
      pages.push({
        key: `admin-setting-${entry.id}`,
        to: entry.route,
        labelKey: entry.labelKey,
        icon: entry.icon,
        groupKey: 'admin-system',
        groupLabelKey: 'admin.nav.groups.system'
      })
    }
  } else {
    for (const entry of adminSettingsCatalog) {
      if (canEditAdminSetting(entry, false)) {
        pages.push({
          key: `admin-setting-${entry.id}`,
          to: entry.route,
          labelKey: entry.labelKey,
          icon: entry.icon,
          groupKey: 'admin-operations',
          groupLabelKey: 'admin.nav.groups.operations'
        })
      }
    }
  }

  const deduped = new Map<string, AdminCommandPageEntry>()
  for (const page of pages) {
    const normalized = cleanPath(page.to)
    if (!deduped.has(normalized)) deduped.set(normalized, page)
  }
  return Array.from(deduped.values())
}

/**
 * 根据当前后台路由解析顶栏动态面包屑层级。
 */
export function resolveAdminBreadcrumbs(pathOrFullPath: string, isAdministrator: boolean): AdminBreadcrumbSegment[] {
  const normalized = cleanPath(pathOrFullPath)
  if (normalized === '/admin') {
    return [
      { key: 'admin-overview', labelKey: 'admin.nav.groups.overview' },
      { key: 'admin-dashboard', labelKey: 'admin.nav.items.dashboard' }
    ]
  }

  if (normalized === '/admin/system') {
    return [
      { key: 'admin-system', labelKey: 'admin.nav.items.systemSettings' }
    ]
  }

  if (normalized.startsWith('/admin/system/')) {
    const section = normalized.slice('/admin/system/'.length)
    const entry = resolveAdminSettingsEntry(section)
    if (entry) {
      return [
        isAdministrator
          ? { key: 'admin-system', labelKey: 'admin.nav.items.systemSettings', to: '/admin/system' }
          : { key: 'admin-system', labelKey: 'admin.nav.items.systemSettings' },
        { key: `admin-setting-${entry.id}`, labelKey: entry.labelKey }
      ]
    }
  }

  if (normalized.startsWith('/admin/users/') && normalized !== '/admin/users') {
    return [
      { key: 'admin-governance', labelKey: 'admin.nav.groups.governance' },
      { key: 'admin-users', labelKey: 'admin.nav.items.users', to: '/admin/users' },
      { key: 'admin-user-detail', labelKey: 'admin.users.detail.breadcrumb' }
    ]
  }

  if (normalized.startsWith('/admin/content/documents/') && normalized !== '/admin/content/documents') {
    return [
      { key: 'admin-content', labelKey: 'admin.nav.groups.content' },
      { key: 'admin-documentation', labelKey: 'admin.nav.items.documentation', to: '/admin/content/documents' },
      { key: 'admin-document-editor', labelKey: 'admin.nav.items.documentEditor' }
    ]
  }

  if (normalized.startsWith('/admin/commerce/orders/') && normalized !== '/admin/commerce/orders') {
    return [
      { key: 'admin-commerce', labelKey: 'admin.nav.groups.commerce' },
      { key: 'admin-orders', labelKey: 'admin.nav.items.orders', to: '/admin/commerce/orders' },
      { key: 'admin-order-detail', labelKey: 'admin.orders.detail.breadcrumb' }
    ]
  }

  const groups = navigationGroupsForAdmin(isAdministrator)
  let bestMatch: { length: number, segments: AdminBreadcrumbSegment[] } | null = null

  for (const group of groups) {
    for (const item of group.items) {
      if (item.children?.length) {
        for (const child of item.children) {
          if (!child.labelKey) continue
          const childPath = cleanPath(child.to)
          if (normalized === childPath || normalized.startsWith(`${childPath}/`)) {
            if (!bestMatch || childPath.length > bestMatch.length) {
              bestMatch = {
                length: childPath.length,
                segments: [
                  { key: group.key, labelKey: group.labelKey },
                  { key: item.key, labelKey: item.labelKey, to: item.to },
                  { key: child.key, labelKey: child.labelKey }
                ]
              }
            }
          }
        }
      } else {
        const itemPath = cleanPath(item.to)
        if (itemPath !== '/admin' && (normalized === itemPath || normalized.startsWith(`${itemPath}/`))) {
          if (!bestMatch || itemPath.length > bestMatch.length) {
            bestMatch = {
              length: itemPath.length,
              segments: [
                { key: group.key, labelKey: group.labelKey },
                { key: item.key, labelKey: item.labelKey }
              ]
            }
          }
        }
      }
    }
  }

  return bestMatch?.segments ?? [{ key: 'admin-overview', labelKey: 'admin.brand' }]
}
