/**
 * 主题编辑器：抽屉开没开、正在改的那份（草稿）、保存与放弃。
 *
 * 草稿放在共享状态里，整站（样式、侧栏、顶栏、首页）都按它实时变。抽屉跟着页面外壳常驻，
 * 换页也不关——改首页布局时可以直接去首页看效果。保存之前什么都不生效，刷新页面草稿就没了。
 */
import { computed, getCurrentScope, onScopeDispose, watch } from 'vue'
import { useI18n, useRuntimeConfig, useState } from '#imports'
import { fetchMyTheme, saveMyTheme } from '../../features/theme/api/theme'
import { defaultThemeSettings, normalizeThemeSettings, shortcutProblem, type ThemeSettings } from '../../features/theme/model/settings'
import { useFeedback } from '../ui/useFeedback'
import { useCurrentUserProfile } from '../user/useCurrentUserProfile'
import { useThemeDraft } from './useUserTheme'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { ApiError } from '../../services/http'

export function useThemeEditor() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { t } = useI18n()
  const feedback = useFeedback()
  const profile = useCurrentUserProfile()

  const open = useState<boolean>('theme-editor-open', () => false)
  const draft = useThemeDraft()
  /** 打开编辑器时已保存的那份（序列化后），用来判断改没改过 */
  const baseline = useState<string | null>('theme-editor-baseline', () => null)
  const busy = useState<boolean>('theme-editor-busy', () => false)
  const generation = useState<number>('theme-editor-generation', () => 0)
  const { sessionKey } = useAuthSession()
  const requests = useRequestScope(() => JSON.stringify([sessionKey.value, generation.value]))
  let ownedGeneration: number | null = null
  if (getCurrentScope()) onScopeDispose(() => {
    if (ownedGeneration === generation.value) {
      generation.value += 1
      busy.value = false
    }
  })
  watch(sessionKey, finish, { flush: 'sync' })

  const dirty = computed(() => draft.value !== null && JSON.stringify(draft.value) !== baseline.value)

  /**
   * 打开编辑器。从自己的主题开始改（停用着的也是），还没有就从站点默认开始；
   * 给了 from（导入的文件）就从它开始——它与已保存的不同，所以一打开就算改过，要保存才生效。
   * 已经开着时只换掉草稿。
   */
  async function start(from?: ThemeSettings): Promise<boolean> {
    if (open.value && draft.value) {
      if (from) draft.value = normalizeThemeSettings(from)
      return true
    }
    if (busy.value) return false
    const request = requests.begin()
    if (!request.current()) return false
    const operationGeneration = generation.value
    ownedGeneration = operationGeneration
    busy.value = true
    try {
      const mine = await fetchMyTheme({ apiBase, signal: request.signal })
      if (!request.current()) return false
      const saved = mine?.settings ?? defaultThemeSettings()
      baseline.value = JSON.stringify(saved)
      draft.value = normalizeThemeSettings(from ?? saved)
      open.value = true
      return true
    } catch (error) {
      // 全局错误钩子已提示
      if (!request.current() && error instanceof ApiError) error.silent = true
      return false
    } finally {
      if (request.current()) busy.value = false
      if (ownedGeneration === operationGeneration) ownedGeneration = null
      request.finish()
    }
  }

  /** 换掉整份草稿（套用预设、恢复默认）。 */
  function replace(next: ThemeSettings) {
    if (draft.value) draft.value = normalizeThemeSettings(next)
  }

  /** 保存并使用。成功后整站换成保存下来的样子，抽屉关上。快捷入口没填对的先改好再存。 */
  async function save(): Promise<boolean> {
    if (!draft.value || busy.value) return false
    if (draft.value.sidebar.shortcuts.some(shortcut => shortcutProblem(shortcut))) {
      feedback.error(t('theme.editor.fixShortcuts'))
      return false
    }
    const request = requests.begin()
    if (!request.current()) return false
    const operationGeneration = generation.value
    ownedGeneration = operationGeneration
    busy.value = true
    try {
      // 存的就是页面上正在显示的那份：校验过、只留生效的背景那一种
      const saved = await saveMyTheme({ enabled: true, settings: normalizeThemeSettings(draft.value) },
        { apiBase, signal: request.signal })
      if (!request.current()) return false
      profile.setTheme(saved.settings)
      finish()
      feedback.success(t('theme.editor.saved'))
      return true
    } catch (error) {
      if (!request.current() && error instanceof ApiError) error.silent = true
      return false
    } finally {
      if (request.current()) busy.value = false
      if (ownedGeneration === operationGeneration) ownedGeneration = null
      request.finish()
    }
  }

  /** 不要这些改动：草稿作废，回到保存过的样子。 */
  function discard() {
    finish()
  }

  function finish() {
    generation.value += 1
    busy.value = false
    draft.value = null
    baseline.value = null
    open.value = false
  }

  return { open, draft, dirty, busy, start, replace, save, discard }
}
