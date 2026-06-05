export type LocaleCode = 'zh-CN' | 'en-US'

export type ThemeMode = 'light' | 'dark' | 'system'

export interface NavigationItem {
  key: string
  to: string
  icon: string
  labelKey: string
}

export interface NavigationGroup {
  key: string
  labelKey: string
  items: NavigationItem[]
}
