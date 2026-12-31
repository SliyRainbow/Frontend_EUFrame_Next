import { computed, ref, toValue, useId, type ComputedRef, type MaybeRefOrGetter, type Ref } from 'vue'

export interface ComboboxInputAttrs {
  'role': 'combobox'
  'aria-autocomplete': 'list'
  'aria-expanded': 'true' | 'false'
  'aria-controls'?: string
  'aria-activedescendant'?: string
}

export interface ComboboxListboxAttrs {
  id: string
  role: 'listbox'
}

export interface ComboboxOptionAttrs {
  'id': string
  'role': 'option'
  'aria-selected': 'true' | 'false'
}

export interface ComboboxGroupAttrs {
  'role': 'group'
  'aria-labelledby': string
}

export interface UseComboboxOptions {
  /** Whether the controlled popup (listbox or alternate panel) is currently open and mounted in the DOM. */
  isOpen: MaybeRefOrGetter<boolean>
  /** Total number of selectable options currently rendered in the listbox. */
  itemCount: MaybeRefOrGetter<number>
  /** Optional prefix for SSR-safe generated IDs. A sanitized `useId()` token is appended for uniqueness. */
  idPrefix?: MaybeRefOrGetter<string | undefined>
  /**
   * Optional ID of the currently mounted popup element controlled by the combobox input.
   * Defaults to `listboxId` when omitted or undefined.
   */
  controlsId?: MaybeRefOrGetter<string | undefined>
  /** Initial active option index (defaults to `-1`, meaning no option is active). */
  initialIndex?: number
  /** Optional external `activeIndex` ref when the caller owns the state. */
  activeIndex?: Ref<number>
}

export interface UseComboboxReturn {
  listboxId: ComputedRef<string>
  activeIndex: Ref<number>
  activeOptionId: ComputedRef<string | undefined>
  optionId: (index: number) => string
  groupLabelId: (key: string | number) => string
  inputAttrs: ComputedRef<ComboboxInputAttrs>
  listboxAttrs: ComputedRef<ComboboxListboxAttrs>
  optionAttrs: (index: number) => ComboboxOptionAttrs
  groupAttrs: (key: string | number) => ComboboxGroupAttrs
  moveActive: (delta: number) => number
  setActiveIndex: (index: number) => void
  resetActive: (index?: number) => void
}

/**
 * Sanitizes an ID segment so generated DOM IDs remain valid CSS selectors and HTML IDs.
 */
export function sanitizeComboboxSegment(segment: string | number): string {
  const normalized = String(segment)
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return normalized || 'item'
}

/**
 * Shared WAI-ARIA APG Combobox Pattern composable:
 * - SSR-safe sanitized `useId()` identifiers for listbox, options, and optional groups
 * - Reactive `activeIndex` and `activeOptionId` tracking virtual focus on the `<input>`
 * - Attribute helpers that omit `aria-controls` when closed/unmounted and omit
 *   `aria-activedescendant` when no valid option is active
 */
export function useCombobox(options: UseComboboxOptions): UseComboboxReturn {
  const uniqueToken = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const defaultIndex = options.initialIndex ?? -1
  const activeIndex = options.activeIndex ?? ref<number>(defaultIndex)

  const baseId = computed(() => {
    const provided = toValue(options.idPrefix)
    const prefix = provided && provided.trim() ? sanitizeComboboxSegment(provided) : 'combobox'
    return uniqueToken ? `${prefix}-${uniqueToken}` : prefix
  })

  const listboxId = computed(() => `${baseId.value}-listbox`)
  const resolvedOpen = computed(() => Boolean(toValue(options.isOpen)))
  const resolvedCount = computed(() => Math.max(0, toValue(options.itemCount)))
  const resolvedControlsId = computed<string | undefined>(() => {
    if (!resolvedOpen.value) return undefined
    const customId = options.controlsId !== undefined ? toValue(options.controlsId) : undefined
    return customId ?? listboxId.value
  })

  function optionId(index: number): string {
    return `${baseId.value}-option-${index}`
  }

  function groupLabelId(key: string | number): string {
    return `${baseId.value}-group-${sanitizeComboboxSegment(key)}`
  }

  const activeOptionId = computed<string | undefined>(() => {
    if (!resolvedOpen.value) return undefined
    if (resolvedControlsId.value !== listboxId.value) return undefined
    const index = activeIndex.value
    if (index < 0 || index >= resolvedCount.value) return undefined
    return optionId(index)
  })

  const inputAttrs = computed<ComboboxInputAttrs>(() => {
    const expanded = resolvedOpen.value
    const attrs: ComboboxInputAttrs = {
      'role': 'combobox',
      'aria-autocomplete': 'list',
      'aria-expanded': expanded ? 'true' : 'false'
    }
    const controlsId = resolvedControlsId.value
    if (expanded && controlsId) {
      attrs['aria-controls'] = controlsId
    }
    const activeId = activeOptionId.value
    if (activeId) {
      attrs['aria-activedescendant'] = activeId
    }
    return attrs
  })

  const listboxAttrs = computed<ComboboxListboxAttrs>(() => ({
    id: listboxId.value,
    role: 'listbox'
  }))

  function optionAttrs(index: number): ComboboxOptionAttrs {
    return {
      'id': optionId(index),
      'role': 'option',
      'aria-selected': activeIndex.value === index ? 'true' : 'false'
    }
  }

  function groupAttrs(key: string | number): ComboboxGroupAttrs {
    return {
      'role': 'group',
      'aria-labelledby': groupLabelId(key)
    }
  }

  function moveActive(delta: number): number {
    const count = resolvedCount.value
    if (count <= 0) return -1
    const current = activeIndex.value
    let next: number
    if (current < 0 || current >= count) {
      next = delta >= 0 ? 0 : count - 1
    } else {
      next = ((current + delta) % count + count) % count
    }
    activeIndex.value = next
    return next
  }

  function setActiveIndex(index: number): void {
    activeIndex.value = index
  }

  function resetActive(index = defaultIndex): void {
    activeIndex.value = index
  }

  return {
    listboxId,
    activeIndex,
    activeOptionId,
    optionId,
    groupLabelId,
    inputAttrs,
    listboxAttrs,
    optionAttrs,
    groupAttrs,
    moveActive,
    setActiveIndex,
    resetActive
  }
}
