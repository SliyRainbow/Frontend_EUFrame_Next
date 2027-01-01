<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import UIcon from './UIcon.vue'
import { createTransitionInteraction } from '../../utils/uiMotion'

export interface UMdSelectOption {
  value: string
  label: string
}

const props = withDefaults(defineProps<{
  modelValue: string
  options: UMdSelectOption[]
  label?: string
  ariaLabel?: string
  supporting?: string
  error?: string
  disabled?: boolean
  required?: boolean
  variant?: 'filled' | 'outlined'
  size?: 'xs' | 'sm' | 'md' | 'lg'
  menuPositioning?: 'absolute' | 'fixed'
  testId?: string
}>(), {
  label: '',
  ariaLabel: '',
  supporting: '',
  error: '',
  disabled: false,
  required: false,
  variant: 'filled',
  size: 'lg',
  menuPositioning: 'absolute',
  testId: 'md-select'
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const instanceId = useId().replaceAll(':', '')
const labelId = `md-select-label-${instanceId}`
const listboxId = `md-select-listbox-${instanceId}`
const supportingId = `md-select-supporting-${instanceId}`
const errorId = `md-select-error-${instanceId}`
const rootRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const listboxRef = ref<HTMLUListElement | null>(null)
const open = ref(false)
const activeIndex = ref(-1)
const interaction = createTransitionInteraction()
const placement = ref<'top' | 'bottom'>('bottom')
const SELECT_MAX_HEIGHT = 480
const SCROLL_LISTENER_OPTIONS: AddEventListenerOptions = { capture: true, passive: true }
const RESIZE_LISTENER_OPTIONS: AddEventListenerOptions = { passive: true }
const maxListHeight = ref(SELECT_MAX_HEIGHT)
const listFitsWithoutScroll = ref(true)
const fixedPosition = ref<Record<string, string>>({})
let placementFrameId: number | null = null

const selectedIndex = computed(() => props.options.findIndex(option => option.value === props.modelValue))
const selectedOption = computed(() => props.options[selectedIndex.value])
const activeOptionId = computed(() => {
  if (!open.value || activeIndex.value < 0) return undefined
  return optionId(activeIndex.value)
})
const describedBy = computed(() => {
  const ids: string[] = []
  if (props.error) ids.push(errorId)
  if (props.supporting) ids.push(supportingId)
  return ids.join(' ') || undefined
})
const listStyle = computed<Record<string, string>>(() => ({
  maxHeight: `${maxListHeight.value}px`,
  ...(listFitsWithoutScroll.value ? { overflowY: 'hidden' } : {}),
  ...(props.menuPositioning === 'fixed' ? fixedPosition.value : {})
}))

function optionId(index: number): string {
  return `md-select-option-${instanceId}-${index}`
}

function clampIndex(index: number): number {
  if (props.options.length === 0) return -1
  return Math.min(Math.max(index, 0), props.options.length - 1)
}

function setActive(index: number) {
  activeIndex.value = clampIndex(index)
  nextTick(() => {
    if (!open.value || props.disabled) return
    document.getElementById(optionId(activeIndex.value))?.scrollIntoView({ block: 'nearest' })
  })
}

function updatePlacement() {
  const trigger = triggerRef.value
  if (!trigger || typeof window === 'undefined') return
  const rect = trigger.getBoundingClientRect()
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight
  const gap = 8
  const margin = 12
  const availableBelow = Math.max(0, viewportHeight - rect.bottom - gap - margin)
  const availableAbove = Math.max(0, rect.top - gap - margin)
  const naturalHeight = Math.ceil(listboxRef.value?.scrollHeight || (props.options.length * 44 + 8))
  const wanted = Math.min(naturalHeight, SELECT_MAX_HEIGHT)
  placement.value = availableBelow < wanted && availableAbove > availableBelow ? 'top' : 'bottom'
  const available = placement.value === 'bottom' ? availableBelow : availableAbove
  const resolved = Math.max(120, Math.floor(Math.min(SELECT_MAX_HEIGHT, available)))
  maxListHeight.value = resolved
  listFitsWithoutScroll.value = naturalHeight > 0 && naturalHeight <= resolved
  if (props.menuPositioning === 'fixed') {
    const nextLeft = `${Math.round(rect.left)}px`
    const nextWidth = `${Math.round(rect.width)}px`
    const nextTop = placement.value === 'bottom' ? `${Math.round(rect.bottom + gap)}px` : 'auto'
    const nextBottom = placement.value === 'bottom' ? 'auto' : `${Math.round(viewportHeight - rect.top + gap)}px`
    const current = fixedPosition.value
    if (
      current.position !== 'fixed'
      || current.zIndex !== '90'
      || current.left !== nextLeft
      || current.width !== nextWidth
      || current.top !== nextTop
      || current.bottom !== nextBottom
    ) {
      fixedPosition.value = {
        position: 'fixed',
        zIndex: '90',
        left: nextLeft,
        width: nextWidth,
        top: nextTop,
        bottom: nextBottom
      }
    }
  }
}

async function openList(initialIndex = selectedIndex.value) {
  if (props.disabled || props.options.length === 0) return
  open.value = true
  activeIndex.value = initialIndex >= 0 ? initialIndex : 0
  await nextTick()
  if (!open.value || props.disabled) return
  updatePlacement()
  document.getElementById(optionId(activeIndex.value))?.scrollIntoView({ block: 'nearest' })
}

function closeList({ restoreFocus = false } = {}) {
  if (!open.value) return
  cancelScheduledPlacement()
  open.value = false
  activeIndex.value = -1
  if (restoreFocus) nextTick(() => triggerRef.value?.focus())
}

function choose(index: number) {
  if (!open.value || props.disabled) return
  const option = props.options[index]
  if (!option) return
  if (option.value !== props.modelValue) emit('update:modelValue', option.value)
  closeList({ restoreFocus: true })
}

function toggleList() {
  if (open.value) closeList()
  else void openList()
}

function handleKeydown(event: KeyboardEvent) {
  if (props.disabled) return
  if (!open.value && event.currentTarget !== triggerRef.value) return

  if (!open.value) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      const initial = event.key === 'End'
        ? props.options.length - 1
        : event.key === 'ArrowUp'
          ? (selectedIndex.value >= 0 ? selectedIndex.value : props.options.length - 1)
          : (selectedIndex.value >= 0 ? selectedIndex.value : 0)
      void openList(initial)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      void openList()
    }
    return
  }

  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      setActive(activeIndex.value >= props.options.length - 1 ? 0 : activeIndex.value + 1)
      break
    case 'ArrowUp':
      event.preventDefault()
      setActive(activeIndex.value <= 0 ? props.options.length - 1 : activeIndex.value - 1)
      break
    case 'Home':
      event.preventDefault()
      setActive(0)
      break
    case 'End':
      event.preventDefault()
      setActive(props.options.length - 1)
      break
    case 'Enter':
    case ' ':
      event.preventDefault()
      choose(activeIndex.value)
      break
    case 'Escape':
      event.preventDefault()
      event.stopPropagation()
      closeList({ restoreFocus: true })
      break
    case 'Tab':
      closeList()
      break
  }
}

function handleDocumentPointerDown(event: PointerEvent) {
  const target = event.target as Node | null
  if (open.value && (!target || (!rootRef.value?.contains(target) && !listboxRef.value?.contains(target)))) {
    closeList()
  }
}

function cancelScheduledPlacement() {
  if (placementFrameId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
    window.cancelAnimationFrame(placementFrameId)
  }
  placementFrameId = null
}

function handleViewportChange(event?: Event) {
  if (!open.value) return
  if (
    event?.type === 'scroll'
    && listboxRef.value
    && (event.target === listboxRef.value || (event.target instanceof Node && listboxRef.value.contains(event.target)))
  ) {
    return
  }
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    updatePlacement()
    return
  }
  if (placementFrameId !== null) return
  placementFrameId = window.requestAnimationFrame(() => {
    placementFrameId = null
    if (open.value) updatePlacement()
  })
}

watch(open, (isOpen) => {
  if (typeof window === 'undefined') return
  if (isOpen) {
    document.addEventListener('pointerdown', handleDocumentPointerDown)
    window.addEventListener('resize', handleViewportChange, RESIZE_LISTENER_OPTIONS)
    window.addEventListener('scroll', handleViewportChange, SCROLL_LISTENER_OPTIONS)
  } else {
    cancelScheduledPlacement()
    document.removeEventListener('pointerdown', handleDocumentPointerDown)
    window.removeEventListener('resize', handleViewportChange, RESIZE_LISTENER_OPTIONS)
    window.removeEventListener('scroll', handleViewportChange, SCROLL_LISTENER_OPTIONS)
  }
})

onBeforeUnmount(() => {
  cancelScheduledPlacement()
  if (typeof document !== 'undefined') {
    document.removeEventListener('pointerdown', handleDocumentPointerDown)
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', handleViewportChange, RESIZE_LISTENER_OPTIONS)
    window.removeEventListener('scroll', handleViewportChange, SCROLL_LISTENER_OPTIONS)
  }
})

watch(() => props.disabled, (disabled) => {
  if (disabled) closeList()
})

watch(() => props.options, () => {
  if (open.value) setActive(activeIndex.value)
})
</script>

<template>
  <div
    ref="rootRef"
    class="md-select"
    :class="[
      `md-select--${size}`,
      {
        'md-select--outlined': variant === 'outlined',
        'md-select--open': open,
        'md-select--error': error,
        'md-select--disabled': disabled
      }
    ]"
    :data-testid="testId"
  >
    <div class="md-select__field">
      <span v-if="label" :id="labelId" class="md-select__label">
        {{ label }}<span v-if="required" aria-hidden="true" class="md-select__required"> *</span>
      </span>

      <button
        ref="triggerRef"
        type="button"
        class="md-select__trigger"
        role="combobox"
        aria-haspopup="listbox"
        :aria-expanded="open"
        :aria-controls="listboxId"
        :aria-activedescendant="activeOptionId"
        :aria-labelledby="label ? labelId : undefined"
        :aria-label="ariaLabel || label || undefined"
        :aria-describedby="describedBy"
        :aria-invalid="error ? 'true' : undefined"
        :aria-required="required ? 'true' : undefined"
        :disabled="disabled"
        @click="toggleList"
        @keydown="handleKeydown"
      >
        <span class="md-select__value">{{ selectedOption?.label ?? '' }}</span>
        <UIcon name="i-lucide-chevron-down" class="md-select__icon" aria-hidden="true" />
      </button>

      <Teleport to="body" :disabled="menuPositioning !== 'fixed'">
        <Transition name="ui-popover" @before-enter="interaction.restore" @before-leave="interaction.suspend" @after-leave="interaction.restore" @leave-cancelled="interaction.restore">
          <ul
            v-if="open"
            :id="listboxId"
            ref="listboxRef"
            role="listbox"
            :inert="disabled"
            tabindex="-1"
            class="md-select__listbox"
            :data-placement="placement"
            :class="menuPositioning === 'fixed' ? '' : (placement === 'top' ? 'md-select__listbox--top' : 'md-select__listbox--bottom')"
            :style="listStyle"
            :aria-labelledby="label ? labelId : undefined"
            :aria-label="!label && ariaLabel ? ariaLabel : undefined"
            @keydown="handleKeydown"
          >
            <li
              v-for="(option, index) in options"
              :id="optionId(index)"
              :key="option.value"
              role="option"
              class="md-select__option"
              :class="{ 'md-select__option--active': index === activeIndex }"
              :aria-selected="option.value === modelValue"
              @pointermove="activeIndex = index"
              @pointerdown.prevent="choose(index)"
            >
              <span>{{ option.label }}</span>
              <UIcon v-if="option.value === modelValue" name="i-lucide-check" class="md-select__check" aria-hidden="true" />
            </li>
          </ul>
        </Transition>
      </Teleport>
    </div>

    <p v-if="error" :id="errorId" role="alert" class="md-select__message md-select__message--error">
      {{ error }}
    </p>
    <p v-if="supporting" :id="supportingId" class="md-select__message">
      {{ supporting }}
    </p>
  </div>
</template>

<style scoped>
.md-select {
  position: relative;
  width: 100%;
  align-self: start;
  color: var(--md-sys-color-on-surface);
}

.md-select__field {
  position: relative;
  width: 100%;
}

.md-select__label {
  display: block;
  margin-bottom: 6px;
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1.25rem;
}

.md-select--outlined .md-select__label {
  position: absolute;
  top: 0;
  left: 12px;
  z-index: 1;
  margin-bottom: 0;
  padding: 0 4px;
  border-radius: 2px;
  background: var(--md-select-notch-bg, var(--md-sys-color-surface-container-lowest));
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
  font-weight: 400;
  line-height: 1rem;
  transform: translateY(-50%);
  pointer-events: none;
  transition: color var(--ui-duration-fast) var(--md-motion-emphasized);
}

.md-select--outlined.md-select--open .md-select__label,
.md-select--outlined .md-select__field:focus-within .md-select__label {
  color: var(--md-sys-color-primary);
}

.md-select--outlined.md-select--error .md-select__label {
  color: var(--md-sys-color-error);
}

.md-select__required,
.md-select__message--error {
  color: var(--md-sys-color-error);
}

.md-select__trigger {
  display: flex;
  width: 100%;
  height: 48px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border-radius: var(--md-sys-shape-small);
  background: var(--md-sys-color-surface-container-high);
  padding: 0 12px;
  color: var(--md-sys-color-on-surface);
  font: inherit;
  font-size: 0.9375rem;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized), border-color var(--ui-duration-fast) var(--md-motion-emphasized), outline-color var(--ui-duration-fast) var(--md-motion-emphasized);
}

.md-select--outlined .md-select__trigger {
  border: 1px solid var(--md-sys-color-outline);
  background: transparent;
  padding: 0 16px;
  font-size: 1rem;
}

.md-select__trigger:hover:not(:disabled) {
  background: var(--md-sys-color-surface-container-highest);
}

.md-select--outlined .md-select__trigger:hover:not(:disabled) {
  border-color: var(--md-sys-color-on-surface);
  background: transparent;
}

.md-select__trigger:focus-visible,
.md-select--open .md-select__trigger {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 0;
}

.md-select--outlined .md-select__trigger:focus-visible,
.md-select--outlined.md-select--open .md-select__trigger {
  border-color: var(--md-sys-color-primary);
  outline: 1px solid var(--md-sys-color-primary);
  outline-offset: 0;
}

.md-select--error .md-select__trigger {
  outline-color: var(--md-sys-color-error);
}

.md-select--outlined.md-select--error .md-select__trigger {
  border-color: var(--md-sys-color-error);
  outline-color: var(--md-sys-color-error);
}

.md-select__value {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.md-select__icon {
  width: 18px;
  height: 18px;
  flex: none;
  color: var(--md-sys-color-on-surface-variant);
  transition: transform var(--ui-duration-fast) var(--md-motion-emphasized);
}

.md-select--open .md-select__icon {
  transform: rotate(180deg);
}

.md-select__listbox {
  position: absolute;
  z-index: 80;
  left: 0;
  width: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
  border-radius: var(--md-sys-shape-medium);
  background: var(--md-sys-color-surface-container-high);
  padding: 4px;
  color: var(--md-sys-color-on-surface);
  box-shadow: 0 4px 16px rgb(0 0 0 / 16%) !important;
}

.md-select__listbox--bottom {
  top: calc(100% + 8px);
}

.md-select__listbox--top {
  bottom: calc(100% + 8px);
}

.md-select__option {
  display: flex;
  min-height: 44px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  border-radius: var(--md-sys-shape-small);
  padding: 0 12px;
  font-size: 0.875rem;
  cursor: pointer;
}

@media (pointer: coarse) {
  .md-select__option {
    min-height: 48px;
  }
}

.md-select__option:hover,
.md-select__option--active {
  background: var(--md-sys-color-surface-container-highest);
}

.md-select__option[aria-selected="true"] {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}

.md-select__check {
  width: 18px;
  height: 18px;
  flex: none;
}

.md-select__message {
  margin: 4px 12px 0;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
  line-height: 1rem;
}

.md-select--md .md-select__trigger {
  height: 44px;
  font-size: 0.875rem;
}

.md-select--sm .md-select__label {
  margin-bottom: 4px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
  line-height: 1rem;
}

.md-select--sm .md-select__trigger {
  height: 40px;
  padding: 0 12px;
  gap: 8px;
  font-size: 0.875rem;
}

.md-select--xs {
  width: auto;
}

.md-select--xs .md-select__trigger {
  height: 24px;
  border-radius: 9999px;
  padding: 0 10px;
  gap: 4px;
  font-size: 0.75rem;
  font-weight: 500;
}

.md-select--xs .md-select__icon {
  width: 14px;
  height: 14px;
}

.md-select--xs .md-select__listbox {
  left: auto;
  right: 0;
  width: max-content;
  min-width: 11.5rem;
  max-width: min(16rem, 85vw);
}

.md-select--xs .md-select__option {
  min-height: 40px;
  padding: 0 10px;
  font-size: 0.8125rem;
}

.md-select--sm .md-select__option {
  min-height: 40px;
  padding: 0 12px;
  font-size: 0.8125rem;
}

.md-select--disabled {
  opacity: 0.38;
}

.md-select--disabled .md-select__trigger {
  cursor: not-allowed;
}

@media (prefers-reduced-motion: reduce) {
  .md-select__trigger,
  .md-select__icon {
    transition: none;
  }
}
</style>
