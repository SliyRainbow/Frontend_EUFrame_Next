/**
 * 此刻生效的主题：编辑器里正在改的那份（草稿）优先，其次是自己正在用的（资料接口带来的，服务端渲染时就有），
 * 都没有就是站点默认。插件写样式、侧栏排入口、顶栏藏按钮、首页排频道，都从这里读，不各自去拼。
 */
import { computed } from 'vue'
import { useState } from '#imports'
import type { UserProfileVO } from '../../features/user/api/profile'
import { defaultThemeSettings, normalizeThemeSettings, type ThemeSettings } from '../../features/theme/model/theme-settings'

/** 站点默认的设置：只读，给没主题时的布局取值用。 */
const SITE_DEFAULT: Readonly<ThemeSettings> = Object.freeze(defaultThemeSettings())

export function useUserTheme() {
  // 与 useCurrentUserProfile 同一个 key：读同一份资料，不另起一次请求
  const profile = useState<UserProfileVO | null>('current-user-profile', () => null)
  const draft = useThemeDraft()

  /** 自己正在用的主题；缓存里读出来的也再过一遍校验 */
  const saved = computed<ThemeSettings | null>(() => (profile.value?.theme ? normalizeThemeSettings(profile.value.theme) : null))
  /**
   * 要套到页面上的主题；null 是站点默认。草稿也先过一遍校验再用：编辑时输入框里还没填完的值
   * （比如写了一半、还不是站内路径的快捷入口）不会出现在页面上，样式与链接里永远只有合法的值。
   */
  const active = computed<ThemeSettings | null>(() => (draft.value ? normalizeThemeSettings(draft.value) : saved.value))
  /** 布局取值用：没有主题时给站点默认的那份 */
  const settings = computed<Readonly<ThemeSettings>>(() => active.value ?? SITE_DEFAULT)

  return { saved, active, settings }
}

/** 编辑器里正在改的那份；没在编辑为 null。只在浏览器里有值。 */
export function useThemeDraft() {
  return useState<ThemeSettings | null>('theme-draft', () => null)
}
