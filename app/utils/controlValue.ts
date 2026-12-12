/** Material Web 控件（文本框、开关、滑块）在 input / change 事件里带出来的值。 */

export function textOf(event: Event): string {
  return String((event.target as { value?: unknown } | null)?.value ?? '')
}

export function selectedOf(event: Event): boolean {
  return (event.target as { selected?: unknown } | null)?.selected === true
}

export function numberOf(event: Event): number {
  return Number((event.target as { value?: unknown } | null)?.value)
}
