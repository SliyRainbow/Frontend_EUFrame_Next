import type { DecorationKind } from '../model/decoration'
import { toneOf } from '../../../utils/color'

type Translate = (key: string, params?: Record<string, unknown>) => string

const PREFIX = 'decoration'

export function kindLabel(kind: DecorationKind, t: Translate): string {
  return t(`${PREFIX}.kinds.${kind}`)
}

/**
 * 头衔徽章的四个颜色：浅色模式深字浅底，深色模式浅字深底，都由头衔色在固定色调上取，
 * 不论管理员选了什么颜色都看得清。写成 CSS 变量交给组件按模式取用。
 */
export function titleBadgeStyle(color: string): Record<string, string> {
  return {
    '--title-fg-light': toneOf(color, 35) ?? 'currentColor',
    '--title-bg-light': toneOf(color, 93, 20) ?? 'transparent',
    '--title-fg-dark': toneOf(color, 85) ?? 'currentColor',
    '--title-bg-dark': toneOf(color, 25, 24) ?? 'transparent'
  }
}
