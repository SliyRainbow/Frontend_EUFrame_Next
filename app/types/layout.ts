export type LocaleCode = 'zh-CN' | 'en-US'

export type ThemeMode = 'light' | 'dark' | 'system'

export type AppShellMode = 'public' | 'creator' | 'admin' | 'merchant'

/** 二级菜单项：仅出现在某个一级项之下，没有图标（靠缩进与父项区分）。 */
export interface NavigationChild {
  key: string
  to: string
  /** 静态项的 i18n 键。动态项（如子分类）改用已解析的 `label`。 */
  labelKey?: string
  /** 已解析的文案，用于名称来自后台的动态子项（子分类的双语名）。优先于 `labelKey`。 */
  label?: string
  /** Query values that must match before this child is highlighted. */
  activeQuery?: Record<string, string>
  /** Query keys that must be absent before this child is highlighted (e.g. "all" entries). */
  absentQuery?: string[]
  /** Optional pending-count key resolved from layout navigation badges. */
  badgeKey?: string
}

export interface NavigationItem {
  key: string
  to: string
  icon: string
  labelKey: string
  /** 已写好的文案，优先于 labelKey：用户在主题里给快捷入口起的名字（只当文字显示） */
  label?: string
  /** 可选二级菜单；存在时侧栏将该项渲染为可展开分组。 */
  children?: NavigationChild[]
  /**
   * 扁平一级工作台额外匹配的关联路径前缀（如「评论与评价」同时匹配 `/admin/comments` 与 `/admin/commerce/evaluations`），
   * 使页内分段切换子路由时侧栏一级菜单始终保持高亮，无需在侧栏挂载折叠子菜单。
   */
  activePaths?: string[]
  /**
   * 待办数角标的取数键。侧栏只负责按这个键去 `badges` 里查数字，
   * 不关心数字怎么来——各 layout 自己把计数喂进来，避免公开端侧栏牵扯管理端接口。
   */
  badgeKey?: string
}

export interface NavigationGroup {
  key: string
  labelKey: string
  items: NavigationItem[]
}

export interface WorkspaceBreadcrumbSegment {
  key: string
  labelKey: string
  to?: string
}
