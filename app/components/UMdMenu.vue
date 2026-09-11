<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface UMdMenuItem {
  key: string
  label: string
  icon?: string
  disabled?: boolean
  /** 不可逆动作（删除/隐藏）：文字与图标转为 error 色，和普通项区分开 */
  danger?: boolean
}

const props = withDefaults(defineProps<{
  items: UMdMenuItem[]
  ariaLabel?: string
  disabled?: boolean
  testId?: string
  triggerClass?: string
}>(), {
  ariaLabel: '',
  disabled: false,
  testId: 'md-menu',
  triggerClass: ''
})

const emit = defineEmits<{
  select: [item: UMdMenuItem]
}>()

const instanceId = useId().replaceAll(':', '')
const menuId = `md-menu-${instanceId}`
const rootRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const menuRef = ref<HTMLElement | null>(null)
const open = ref(false)
const activeIndex = ref(-1)
const verticalPlacement = ref<'top' | 'bottom'>('bottom')
const horizontalPlacement = ref<'left' | 'right'>('left')
const maxMenuHeight = ref(320)

const enabledIndexes = computed(() => props.items
  .map((item, index) => item.disabled ? -1 : index)
  .filter(index => index >= 0))
const menuStyle = computed(() => ({ maxHeight: `${maxMenuHeight.value}px` }))

function itemElement(index: number): HTMLElement | null {
  return menuRef.value?.querySelector<HTMLElement>(`[data-menu-index="${index}"]`) ?? null
}

function focusItem(index: number) {
  if (!enabledIndexes.value.includes(index)) return
  activeIndex.value = index
  nextTick(() => {
    const element = itemElement(index)
    element?.focus({ preventScroll: true })
    element?.scrollIntoView({ block: 'nearest' })
  })
}

function moveActive(direction: 1 | -1) {
  const indexes = enabledIndexes.value
  if (!indexes.length) return
  const current = indexes.indexOf(activeIndex.value)
  const next = current < 0
    ? (direction > 0 ? 0 : indexes.length - 1)
    : (current + direction + indexes.length) % indexes.length
  focusItem(indexes[next]!)
}

function updatePlacement() {
  const trigger = triggerRef.value
  const menu = menuRef.value
  if (!trigger || !menu || typeof window === 'undefined') return

  const triggerRect = trigger.getBoundingClientRect()
  const menuWidth = Math.max(menu.offsetWidth, 200)
  const viewportWidth = window.innerWidth || document.documentElement.clientWidth
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight
  const gap = 8
  const edge = 8
  const availableBelow = Math.max(0, viewportHeight - triggerRect.bottom - gap - edge)
  const availableAbove = Math.max(0, triggerRect.top - gap - edge)

  verticalPlacement.value = availableBelow < 160 && availableAbove > availableBelow ? 'top' : 'bottom'
  horizontalPlacement.value = triggerRect.left + menuWidth > viewportWidth - edge ? 'right' : 'left'
  maxMenuHeight.value = Math.max(96, Math.min(320, verticalPlacement.value === 'bottom' ? availableBelow : availableAbove))
}

async function openMenu(position: 'first' | 'last' = 'first') {
  if (props.disabled || !enabledIndexes.value.length) return
  open.value = true
  await nextTick()
  updatePlacement()
  const indexes = enabledIndexes.value
  focusItem(position === 'last' ? indexes[indexes.length - 1]! : indexes[0]!)
}

function closeMenu({ restoreFocus = false } = {}) {
  if (!open.value) return
  open.value = false
  activeIndex.value = -1
  if (restoreFocus) nextTick(() => triggerRef.value?.focus({ preventScroll: true }))
}

function choose(index: number) {
  const item = props.items[index]
  if (!item || item.disabled) return
  emit('select', item)
  closeMenu({ restoreFocus: true })
}

function toggleMenu() {
  if (open.value) closeMenu({ restoreFocus: true })
  else void openMenu()
}

function handleTriggerKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'Home' || event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    void openMenu('first')
  } else if (event.key === 'ArrowUp' || event.key === 'End') {
    event.preventDefault()
    void openMenu('last')
  }
}

function handleMenuKeydown(event: KeyboardEvent) {
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      moveActive(1)
      break
    case 'ArrowUp':
      event.preventDefault()
      moveActive(-1)
      break
    case 'Home':
      event.preventDefault()
      focusItem(enabledIndexes.value[0]!)
      break
    case 'End':
      event.preventDefault()
      focusItem(enabledIndexes.value[enabledIndexes.value.length - 1]!)
      break
    case 'Enter':
    case ' ':
      event.preventDefault()
      choose(activeIndex.value)
      break
    case 'Escape':
      event.preventDefault()
      closeMenu({ restoreFocus: true })
      break
    case 'Tab':
      closeMenu()
      break
  }
}

function handleDocumentPointerDown(event: PointerEvent) {
  if (open.value && !rootRef.value?.contains(event.target as Node)) closeMenu()
}

function handleViewportChange() {
  if (open.value) updatePlacement()
}

onMounted(() => {
  document.addEventListener('pointerdown', handleDocumentPointerDown)
  window.addEventListener('resize', handleViewportChange)
  window.addEventListener('scroll', handleViewportChange, true)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
  window.removeEventListener('resize', handleViewportChange)
  window.removeEventListener('scroll', handleViewportChange, true)
})

watch(() => props.disabled, disabled => {
  if (disabled) closeMenu()
})

watch(() => props.items, () => {
  if (open.value && !enabledIndexes.value.includes(activeIndex.value)) {
    const first = enabledIndexes.value[0]
    if (first === undefined) closeMenu({ restoreFocus: true })
    else focusItem(first)
  }
})
</script>

<template>
  <div ref="rootRef" class="md-menu" :data-testid="`${testId}-root`">
    <button
      ref="triggerRef"
      type="button"
      class="md-menu__trigger"
      :class="triggerClass"
      :data-testid="testId"
      aria-haspopup="menu"
      :aria-label="ariaLabel"
      :aria-expanded="open"
      :aria-controls="menuId"
      :disabled="disabled"
      @click="toggleMenu"
      @keydown="handleTriggerKeydown"
    >
      <slot name="trigger" :open="open" />
    </button>

    <Transition name="md-menu-pop">
      <div
        v-if="open"
        :id="menuId"
        ref="menuRef"
        role="menu"
        class="md-menu__surface"
        :class="[
          `md-menu__surface--${verticalPlacement}`,
          `md-menu__surface--${horizontalPlacement}`
        ]"
        :style="menuStyle"
        :aria-label="ariaLabel"
        @keydown="handleMenuKeydown"
      >
        <button
          v-for="(item, index) in items"
          :key="item.key"
          type="button"
          role="menuitem"
          class="md-menu__item"
          :class="{ 'md-menu__item--danger': item.danger }"
          :data-menu-index="index"
          :tabindex="index === activeIndex ? 0 : -1"
          :disabled="item.disabled"
          @focus="activeIndex = index"
          @pointermove="!item.disabled && (activeIndex = index)"
          @click="choose(index)"
        >
          <UIcon v-if="item.icon" :name="item.icon" class="md-menu__item-icon" aria-hidden="true" />
          <span class="md-menu__item-label">{{ item.label }}</span>
        </button>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.md-menu {
  position: relative;
  display: inline-flex;
}

.md-menu__trigger {
  display: inline-flex;
  min-width: 0;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.md-menu__trigger:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}

.md-menu__trigger:disabled {
  cursor: not-allowed;
  opacity: 0.38;
}

.md-menu__surface {
  position: absolute;
  z-index: 90;
  display: grid;
  width: max-content;
  min-width: 200px;
  overflow-y: auto;
  border-radius: 8px;
  background: var(--md-sys-color-surface-container-high);
  padding: 4px;
  color: var(--md-sys-color-on-surface);
  box-shadow: 0 3px 8px rgb(0 0 0 / 20%);
}

.md-menu__surface--bottom { top: calc(100% + 8px); }
.md-menu__surface--top { bottom: calc(100% + 8px); }
.md-menu__surface--left { left: 0; }
.md-menu__surface--right { right: 0; }

.md-menu__item {
  display: flex;
  min-height: 48px;
  align-items: center;
  gap: 12px;
  border-radius: 8px;
  padding: 0 12px;
  color: inherit;
  font: inherit;
  font-size: 0.875rem;
  text-align: left;
  cursor: pointer;
}

.md-menu__item:hover:not(:disabled),
.md-menu__item:focus-visible {
  background: var(--md-sys-color-surface-container-highest);
  outline: none;
}

.md-menu__item:disabled { opacity: 0.38; cursor: not-allowed; }
.md-menu__item--danger,
.md-menu__item--danger .md-menu__item-icon { color: var(--md-sys-color-error); }
.md-menu__item-icon { width: 18px; height: 18px; flex: none; color: var(--md-sys-color-primary); }
.md-menu__item-label { min-width: 0; white-space: nowrap; }

.md-menu-pop-enter-active,
.md-menu-pop-leave-active {
  transition: opacity 120ms ease, transform 120ms var(--md-motion-emphasized);
}

.md-menu-pop-enter-from,
.md-menu-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.98);
}

@media (prefers-reduced-motion: reduce) {
  .md-menu-pop-enter-active,
  .md-menu-pop-leave-active { transition: none; }
}
</style>
