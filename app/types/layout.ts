export type LocaleCode = 'zh-CN' | 'en-US'

export type ThemeMode = 'light' | 'dark' | 'system'

/** 二级菜单项：仅出现在某个一级项之下，没有图标（靠缩进与父项区分）。 */
export interface NavigationChild {
  key: string
  to: string
  labelKey: string
}

export interface NavigationItem {
  key: string
  to: string
  icon: string
  labelKey: string
  /** 可选二级菜单；存在时侧栏将该项渲染为可展开分组。 */
  children?: NavigationChild[]
}

export interface NavigationGroup {
  key: string
  labelKey: string
  items: NavigationItem[]
}
