import { computed, nextTick, ref, toValue, useId, type ComputedRef, type MaybeRefOrGetter, type Ref } from 'vue'

export interface RadiogroupRootAttrs {
  role: 'radiogroup'
}

export interface RadiogroupOptionAttrs {
  'id': string
  'role': 'radio'
  'aria-checked': 'true' | 'false'
  'tabindex': 0 | -1
}

export interface UseRadiogroupOptions<T extends string | number = string> {
  /** Ordered list of radio option keys. */
  keys: MaybeRefOrGetter<readonly T[]>
  /** Currently checked radio option key, or null/undefined when none is checked. */
  activeKey: MaybeRefOrGetter<T | null | undefined>
  /** Invoked when a radio option is selected via keyboard navigation. */
  onSelect: (key: T) => void
  /** Optional prefix for deterministic SSR-safe radio option IDs. */
  idPrefix?: MaybeRefOrGetter<string | undefined>
  /** Optional predicate to skip disabled options during keyboard navigation and focus fallback. */
  isDisabled?: (key: T) => boolean
  /**
   * Whether arrow-key navigation wraps around at the ends of the group.
   * Defaults to `true` per WAI-ARIA Radio Group pattern; set `false` for bounded scales.
   */
  wrap?: MaybeRefOrGetter<boolean>
  /**
   * When `true`, `ArrowUp` advances to the next option and `ArrowDown` moves to the previous option.
   * Useful for ascending numeric rating scales such as star ratings. Defaults to `false`.
   */
  invertVertical?: MaybeRefOrGetter<boolean>
  /** Optional external ref to the `role="radiogroup"` container. */
  radiogroupRef?: Ref<HTMLElement | null>
}

export interface UseRadiogroupReturn<T extends string | number = string> {
  radiogroupRef: Ref<HTMLElement | null>
  idPrefix: ComputedRef<string>
  activeIndex: ComputedRef<number>
  tabbableKey: ComputedRef<T | undefined>
  optionId: (key: T) => string
  isChecked: (key: T) => boolean
  radiogroupAttrs: ComputedRef<RadiogroupRootAttrs>
  optionAttrs: (key: T) => RadiogroupOptionAttrs
  onKeydown: (event: KeyboardEvent) => void
  focusOption: (key: T) => void
}

/**
 * Sanitizes a key segment so generated DOM IDs remain valid CSS selectors and HTML IDs.
 */
export function sanitizeRadiogroupSegment(segment: string | number): string {
  const normalized = String(segment)
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return normalized || 'item'
}

/**
 * Generates a deterministic radio option ID for a given prefix and key.
 */
export function createRadiogroupOptionId(prefix: string, key: string | number): string {
  const safePrefix = sanitizeRadiogroupSegment(prefix)
  const safeKey = sanitizeRadiogroupSegment(key)
  return `${safePrefix}-radio-${safeKey}`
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

/**
 * Shared WAI-ARIA APG Radio Group Pattern composable:
 * - Roving `tabindex` (`0` on checked option or first enabled option, `-1` on others)
 * - Keyboard navigation (`ArrowRight`/`ArrowDown` next, `ArrowLeft`/`ArrowUp` previous, `Home`/`End`)
 * - RTL reversal for horizontal arrow keys, disabled-option skipping, and modifier-key filtering
 * - Configurable wrap-around (default `true`) or boundary clamping (`wrap: false`)
 * - Programmatic DOM focus sync on `nextTick` after selection
 */
export function useRadiogroup<T extends string | number = string>(
  options: UseRadiogroupOptions<T>
): UseRadiogroupReturn<T> {
  const generatedPrefix = `radiogroup-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const radiogroupRef = options.radiogroupRef ?? ref<HTMLElement | null>(null)

  const idPrefix = computed(() => {
    const provided = toValue(options.idPrefix)
    return provided && provided.trim() ? sanitizeRadiogroupSegment(provided) : generatedPrefix
  })

  const resolvedKeys = computed(() => toValue(options.keys))
  const resolvedActiveKey = computed(() => toValue(options.activeKey))
  const resolvedWrap = computed(() => toValue(options.wrap) ?? true)
  const resolvedInvertVertical = computed(() => toValue(options.invertVertical) ?? false)

  const activeIndex = computed(() => {
    const current = resolvedActiveKey.value
    if (current === null || current === undefined) return -1
    return resolvedKeys.value.indexOf(current)
  })

  const tabbableKey = computed<T | undefined>(() => {
    const list = resolvedKeys.value
    const isDisabled = options.isDisabled
    const currentIdx = activeIndex.value
    if (currentIdx >= 0) {
      const current = list[currentIdx]!
      if (!isDisabled || !isDisabled(current)) {
        return current
      }
    }
    if (!isDisabled) return list[0]
    return list.find(key => !isDisabled(key))
  })

  function optionId(key: T): string {
    return createRadiogroupOptionId(idPrefix.value, key)
  }

  function isChecked(key: T): boolean {
    const current = resolvedActiveKey.value
    return current !== null && current !== undefined && current === key
  }

  const radiogroupAttrs = computed<RadiogroupRootAttrs>(() => ({
    role: 'radiogroup'
  }))

  function optionAttrs(key: T): RadiogroupOptionAttrs {
    const checked = isChecked(key)
    const tabbable = tabbableKey.value !== undefined && tabbableKey.value === key
    return {
      'id': optionId(key),
      'role': 'radio',
      'aria-checked': checked ? 'true' : 'false',
      'tabindex': tabbable ? 0 : -1
    }
  }

  function focusOption(key: T): void {
    const targetId = optionId(key)
    const host = radiogroupRef.value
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

  function findNextEnabledIndex(startIndex: number, step: number): number {
    const list = resolvedKeys.value
    const count = list.length
    if (count === 0) return -1
    const isDisabled = options.isDisabled
    const direction = step >= 0 ? 1 : -1

    if (resolvedWrap.value) {
      if (!isDisabled) {
        return ((startIndex + step) % count + count) % count
      }
      let candidate = ((startIndex + step) % count + count) % count
      for (let tried = 0; tried < count; tried += 1) {
        if (!isDisabled(list[candidate]!)) return candidate
        candidate = ((candidate + direction) % count + count) % count
      }
      return -1
    }

    // Bounded (non-wrapping) traversal: step within [0, count - 1], skipping disabled options.
    let candidate = startIndex + step
    while (candidate >= 0 && candidate < count) {
      if (!isDisabled || !isDisabled(list[candidate]!)) return candidate
      candidate += direction
    }

    // Clamped at boundary: stay on current enabled option if valid, otherwise fall back to nearest edge.
    if (startIndex >= 0 && startIndex < count && (!isDisabled || !isDisabled(list[startIndex]!))) {
      return startIndex
    }
    return findEdgeEnabledIndex(direction < 0)
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    const list = resolvedKeys.value
    const count = list.length
    if (count <= 1) return

    const rtl = isRtlContainer(radiogroupRef.value)
    const verticalStep = resolvedInvertVertical.value ? -1 : 1
    const startIndex = activeIndex.value >= 0 ? activeIndex.value : findEdgeEnabledIndex(true)
    if (startIndex < 0) return

    let nextIndex = -1
    if (event.key === 'Home') {
      nextIndex = findEdgeEnabledIndex(true)
    } else if (event.key === 'End') {
      nextIndex = findEdgeEnabledIndex(false)
    } else if (event.key === 'ArrowRight') {
      nextIndex = findNextEnabledIndex(startIndex, rtl ? -1 : 1)
    } else if (event.key === 'ArrowLeft') {
      nextIndex = findNextEnabledIndex(startIndex, rtl ? 1 : -1)
    } else if (event.key === 'ArrowDown') {
      nextIndex = findNextEnabledIndex(startIndex, verticalStep)
    } else if (event.key === 'ArrowUp') {
      nextIndex = findNextEnabledIndex(startIndex, -verticalStep)
    }

    if (nextIndex < 0) return
    const nextKey = list[nextIndex]
    if (nextKey === undefined) return

    event.preventDefault()
    options.onSelect(nextKey)
    void nextTick(() => {
      focusOption(nextKey)
    })
  }

  return {
    radiogroupRef,
    idPrefix,
    activeIndex,
    tabbableKey,
    optionId,
    isChecked,
    radiogroupAttrs,
    optionAttrs,
    onKeydown,
    focusOption
  }
}
