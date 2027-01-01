/**
 * Shared ARIA DOM helpers used across UI composables (combobox, radiogroup, tablist).
 */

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
