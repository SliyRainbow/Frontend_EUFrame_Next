/**
 * Shared ARIA DOM helpers used across UI composables (combobox, radiogroup, tablist) and button primitives.
 */

export type AriaBooleanState = boolean | 'true' | 'false'
export type AriaPressedState = AriaBooleanState | 'mixed'
export type AriaHaspopupState = AriaBooleanState | 'menu' | 'listbox' | 'tree' | 'grid' | 'dialog'
export type AriaCurrentState = AriaBooleanState | 'page' | 'step' | 'location' | 'date' | 'time'

/**
 * Normalizes boolean or string ARIA attribute values into DOM-ready string tokens (`'true'` / `'false'` / token),
 * returning `undefined` when unset so Vue omits the attribute.
 */
export function normalizeAriaAttribute<T extends string>(value: boolean | T | undefined): 'true' | 'false' | T | undefined {
  if (value === undefined) return undefined
  return typeof value === 'boolean' ? (value ? 'true' : 'false') : value
}

/**
 * Sanitizes an ID segment so generated DOM IDs remain valid CSS selectors and HTML IDs.
 */
export function sanitizeAriaIdSegment(segment: string | number): string {
  const normalized = String(segment)
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return normalized || 'item'
}

/**
 * Escapes backslashes and double quotes for safe interpolation into CSS attribute selectors.
 */
export function escapeAttrValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

/**
 * Returns whether the given container element uses right-to-left (RTL) direction,
 * checking the `dir` attribute first and falling back to SSR-safe `getComputedStyle`.
 */
export function isRtlContainer(host: HTMLElement | null): boolean {
  if (!host) return false
  if (host.dir?.toLowerCase() === 'rtl') return true
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    try {
      return window.getComputedStyle(host).direction === 'rtl'
    } catch {
      return false
    }
  }
  return false
}

/**
 * Focuses an ARIA descendant element by ID, preferring lookup within the provided host container
 * and falling back to `document.getElementById` when the host is unavailable or does not contain it.
 */
export function focusAriaElementById(host: HTMLElement | null, targetId: string): void {
  const inHost = host?.querySelector<HTMLElement>(`[id="${escapeAttrValue(targetId)}"]`)
  if (inHost) {
    inHost.focus()
    return
  }
  if (typeof document !== 'undefined') {
    const byId = document.getElementById(targetId)
    if (byId instanceof HTMLElement) {
      byId.focus()
    }
  }
}

/**
 * Returns the index of the first (when `fromStart` is `true`) or last enabled item in `list`,
 * or `-1` when the list is empty or every item is disabled.
 */
export function findEdgeEnabledIndex<T>(
  list: readonly T[],
  fromStart: boolean,
  isDisabled?: (key: T) => boolean
): number {
  const count = list.length
  if (count === 0) return -1
  if (!isDisabled) return fromStart ? 0 : count - 1
  if (fromStart) {
    return list.findIndex(key => !isDisabled(key))
  }
  for (let i = count - 1; i >= 0; i -= 1) {
    if (!isDisabled(list[i]!)) return i
  }
  return -1
}

/**
 * Advances from `startIndex` by `step` with wrap-around, skipping items for which `isDisabled`
 * returns `true`. Returns `-1` when `list` is empty or every item is disabled.
 */
export function findWrappedEnabledIndex<T>(
  list: readonly T[],
  startIndex: number,
  step: number,
  isDisabled?: (key: T) => boolean
): number {
  const count = list.length
  if (count === 0) return -1
  if (!isDisabled) {
    return ((startIndex + step) % count + count) % count
  }
  const direction = step >= 0 ? 1 : -1
  let candidate = ((startIndex + step) % count + count) % count
  for (let tried = 0; tried < count; tried += 1) {
    if (!isDisabled(list[candidate]!)) return candidate
    candidate = ((candidate + direction) % count + count) % count
  }
  return -1
}
