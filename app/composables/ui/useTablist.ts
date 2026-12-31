import { computed, nextTick, ref, toValue, useId, type ComputedRef, type MaybeRefOrGetter, type Ref } from 'vue'

export type TablistOrientation = 'horizontal' | 'vertical' | 'grid'

export interface TablistTabAttrs {
  'id': string
  'role': 'tab'
  'aria-selected': 'true' | 'false'
  'tabindex': 0 | -1
  'aria-controls'?: string
}

export interface TablistPanelAttrs {
  'id': string
  'role': 'tabpanel'
  'aria-labelledby': string
}

export interface TablistRootAttrs {
  'role': 'tablist'
  'aria-orientation'?: 'vertical'
}

export interface UseTablistOptions<T extends string | number = string> {
  /** Ordered list of tab keys. */
  keys: MaybeRefOrGetter<readonly T[]>
  /** Currently active tab key. */
  activeKey: MaybeRefOrGetter<T>
  /** Invoked when a tab is activated via keyboard navigation. */
  onSelect: (key: T) => void
  /** Optional prefix for deterministic SSR-safe tab and panel IDs. */
  idPrefix?: MaybeRefOrGetter<string | undefined>
  /** Navigation orientation: horizontal (default), vertical, or grid (horizontal + vertical). */
  orientation?: MaybeRefOrGetter<TablistOrientation>
  /**
   * Indicates whether the tabpanel for `key` is currently mounted in the DOM.
   * Returning `false` omits `aria-controls` so screen readers do not encounter dangling IDs.
   */
  isPanelMounted?: (key: T) => boolean
  /** Optional predicate to skip disabled tabs during keyboard navigation. */
  isDisabled?: (key: T) => boolean
  /** Optional override for the controlled panel ID (e.g. when sharing an externally owned panel ID). */
  panelIdFor?: (key: T) => string | undefined
  /** Optional external ref to the `role="tablist"` container. */
  tablistRef?: Ref<HTMLElement | null>
}

export interface UseTablistReturn<T extends string | number = string> {
  tablistRef: Ref<HTMLElement | null>
  idPrefix: ComputedRef<string>
  activeIndex: ComputedRef<number>
  tabId: (key: T) => string
  panelId: (key: T) => string
  isActive: (key: T) => boolean
  tablistAttrs: ComputedRef<TablistRootAttrs>
  tabAttrs: (key: T) => TablistTabAttrs
  panelAttrs: (key?: T) => TablistPanelAttrs
  onKeydown: (event: KeyboardEvent) => void
  focusTab: (key: T) => void
}

/**
 * Sanitizes a key segment so generated DOM IDs remain valid CSS selectors and HTML IDs.
 */
export function sanitizeTablistSegment(segment: string | number): string {
  const normalized = String(segment)
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return normalized || 'item'
}

/**
 * Generates deterministic tab and tabpanel IDs for a given prefix and key.
 * Useful when a parent component renders the `role="tabpanel"` outside the child tablist.
 */
export function createTablistIds(prefix: string, key: string | number): { tabId: string, panelId: string } {
  const safePrefix = sanitizeTablistSegment(prefix)
  const safeKey = sanitizeTablistSegment(key)
  return {
    tabId: `${safePrefix}-tab-${safeKey}`,
    panelId: `${safePrefix}-panel-${safeKey}`
  }
}

function escapeAttrValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

function isRtlContainer(host: HTMLElement | null): boolean {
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

function detectGridColumns(host: HTMLElement | null, total: number): number {
  if (!host || total <= 1) return 1
  const tabs = Array.from(host.querySelectorAll<HTMLElement>('[role="tab"]'))
  if (tabs.length <= 1) return 1
  const firstTop = tabs[0]!.offsetTop
  let columns = 0
  for (const tab of tabs) {
    if (Math.abs(tab.offsetTop - firstTop) <= 2) {
      columns += 1
    } else {
      break
    }
  }
  // If all elements report the same offsetTop (e.g. single row or headless DOM),
  // fall back to 1 so ArrowUp/ArrowDown still navigate sequentially.
  if (columns <= 0 || columns >= tabs.length) return 1
  return columns
}

/**
 * Shared WAI-ARIA APG Tabs Pattern composable:
 * - Roving `tabindex` (`0` on active tab, `-1` on inactive tabs)
 * - Keyboard navigation (`ArrowLeft`, `ArrowRight`, `Home`, `End` with wrap-around & RTL support;
 *   `ArrowUp`, `ArrowDown` for vertical and expandable grid tablists)
 * - Deterministic `id`, `aria-controls`, and panel `aria-labelledby` generation without dangling targets
 * - Focus restoration on `nextTick` after tab activation (preserving focus across component tag swaps)
 */
export function useTablist<T extends string | number = string>(
  options: UseTablistOptions<T>
): UseTablistReturn<T> {
  const generatedPrefix = `tablist-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const tablistRef = options.tablistRef ?? ref<HTMLElement | null>(null)

  const idPrefix = computed(() => {
    const provided = toValue(options.idPrefix)
    return provided && provided.trim() ? sanitizeTablistSegment(provided) : generatedPrefix
  })

  const resolvedKeys = computed(() => toValue(options.keys))
  const resolvedActiveKey = computed(() => toValue(options.activeKey))
  const resolvedOrientation = computed<TablistOrientation>(() => toValue(options.orientation) ?? 'horizontal')

  const activeIndex = computed(() => {
    const list = resolvedKeys.value
    const idx = list.indexOf(resolvedActiveKey.value)
    return idx >= 0 ? idx : 0
  })

  function tabId(key: T): string {
    return createTablistIds(idPrefix.value, key).tabId
  }

  function panelId(key: T): string {
    const custom = options.panelIdFor?.(key)
    if (custom) return custom
    return createTablistIds(idPrefix.value, key).panelId
  }

  function isActive(key: T): boolean {
    return resolvedActiveKey.value === key
  }

  const tablistAttrs = computed<TablistRootAttrs>(() => (
    resolvedOrientation.value === 'vertical'
      ? { 'role': 'tablist', 'aria-orientation': 'vertical' }
      : { role: 'tablist' }
  ))

  function tabAttrs(key: T): TablistTabAttrs {
    const active = isActive(key)
    const mounted = options.isPanelMounted ? options.isPanelMounted(key) : true
    const controlledId = mounted ? panelId(key) : undefined
    const attrs: TablistTabAttrs = {
      'id': tabId(key),
      'role': 'tab',
      'aria-selected': active ? 'true' : 'false',
      'tabindex': active ? 0 : -1
    }
    if (controlledId) {
      attrs['aria-controls'] = controlledId
    }
    return attrs
  }

  function panelAttrs(key?: T): TablistPanelAttrs {
    const targetKey = key !== undefined ? key : resolvedActiveKey.value
    return {
      'id': panelId(targetKey),
      'role': 'tabpanel',
      'aria-labelledby': tabId(targetKey)
    }
  }

  function focusTab(key: T): void {
    const targetId = tabId(key)
    const host = tablistRef.value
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

  function findNextEnabledIndex(startIndex: number, step: number): number {
    const list = resolvedKeys.value
    const count = list.length
    if (count === 0) return -1
    const isDisabled = options.isDisabled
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

  function findEdgeEnabledIndex(fromStart: boolean): number {
    const list = resolvedKeys.value
    const count = list.length
    if (count === 0) return -1
    const isDisabled = options.isDisabled
    if (!isDisabled) return fromStart ? 0 : count - 1
    if (fromStart) {
      return list.findIndex(key => !isDisabled(key))
    }
    for (let i = count - 1; i >= 0; i -= 1) {
      if (!isDisabled(list[i]!)) return i
    }
    return -1
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    const list = resolvedKeys.value
    const count = list.length
    if (count <= 1) return

    const orientation = resolvedOrientation.value
    const rtl = isRtlContainer(tablistRef.value)
    const currentIndex = activeIndex.value
    let nextIndex = -1

    if (event.key === 'Home') {
      nextIndex = findEdgeEnabledIndex(true)
    } else if (event.key === 'End') {
      nextIndex = findEdgeEnabledIndex(false)
    } else if (orientation === 'horizontal') {
      if (event.key === 'ArrowRight') {
        nextIndex = findNextEnabledIndex(currentIndex, rtl ? -1 : 1)
      } else if (event.key === 'ArrowLeft') {
        nextIndex = findNextEnabledIndex(currentIndex, rtl ? 1 : -1)
      }
    } else if (orientation === 'vertical') {
      if (event.key === 'ArrowDown') {
        nextIndex = findNextEnabledIndex(currentIndex, 1)
      } else if (event.key === 'ArrowUp') {
        nextIndex = findNextEnabledIndex(currentIndex, -1)
      }
    } else if (orientation === 'grid') {
      if (event.key === 'ArrowRight') {
        nextIndex = findNextEnabledIndex(currentIndex, rtl ? -1 : 1)
      } else if (event.key === 'ArrowLeft') {
        nextIndex = findNextEnabledIndex(currentIndex, rtl ? 1 : -1)
      } else if (event.key === 'ArrowDown') {
        const step = detectGridColumns(tablistRef.value, count)
        nextIndex = findNextEnabledIndex(currentIndex, step)
      } else if (event.key === 'ArrowUp') {
        const step = detectGridColumns(tablistRef.value, count)
        nextIndex = findNextEnabledIndex(currentIndex, -step)
      }
    }

    if (nextIndex < 0) return
    const nextKey = list[nextIndex]
    if (nextKey === undefined) return

    event.preventDefault()
    options.onSelect(nextKey)
    void nextTick(() => {
      focusTab(nextKey)
    })
  }

  return {
    tablistRef,
    idPrefix,
    activeIndex,
    tabId,
    panelId,
    isActive,
    tablistAttrs,
    tabAttrs,
    panelAttrs,
    onKeydown,
    focusTab
  }
}
