<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import UIcon from './UIcon.vue'
import { useFloatingPanel } from '../../composables/ui/useFloatingPanel'
import { createTransitionInteraction } from '../../utils/uiMotion'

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
  maxHeight?: number
}>(), {
  ariaLabel: '',
  disabled: false,
  testId: 'md-menu',
  triggerClass: '',
  maxHeight: undefined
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
const interaction = createTransitionInteraction()
// 菜单 Teleport 到 body、贴着触发按钮 fixed 定位：按视口实际剩余空间自适应展开，避免屏幕充裕时仍截断菜单项产生滚动条
const floating = useFloatingPanel(() => triggerRef.value, menuRef, () => open.value, {
  gap: 8,
  margin: 12,
  maxHeight: props.maxHeight
})

const enabledIndexes = computed(() => props.items
  .map((item, index) => item.disabled ? -1 : index)
  .filter(index => index >= 0))

function itemElement(index: number): HTMLElement | null {
  return menuRef.value?.querySelector<HTMLElement>(`[data-menu-index="${index}"]`) ?? null
}

function focusItem(index: number) {
  if (!open.value || props.disabled || !enabledIndexes.value.includes(index)) return
  if (activeIndex.value === index && document.activeElement === itemElement(index)) return
  activeIndex.value = index
  nextTick(() => {
    if (!open.value || props.disabled || activeIndex.value !== index) return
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

async function openMenu(position: 'first' | 'last' = 'first') {
  if (props.disabled || !enabledIndexes.value.length) return
  open.value = true
  await nextTick()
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
  if (!open.value || props.disabled) return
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
  if (!open.value || props.disabled) return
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
  const target = event.target as Node | null
  if (target && (rootRef.value?.contains(target) || menuRef.value?.contains(target))) return
  closeMenu()
}

// 只在打开期间监听：信息流里每张卡片都有一个菜单，常驻监听会随卡片数量线性增长
watch(open, (isOpen) => {
  if (typeof document === 'undefined') return
  if (isOpen) document.addEventListener('pointerdown', handleDocumentPointerDown)
  else document.removeEventListener('pointerdown', handleDocumentPointerDown)
})

onBeforeUnmount(() => {
  if (typeof document !== 'undefined') document.removeEventListener('pointerdown', handleDocumentPointerDown)
})

watch(() => props.disabled, (disabled) => {
  if (disabled) closeMenu()
})

watch(() => props.items, () => {
  if (!open.value) return
  // 菜单项异步到齐（如先显示「加载中」）会改变高度，重新判断上下方向
  void nextTick(floating.update)
  if (!enabledIndexes.value.includes(activeIndex.value)) {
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

    <Teleport to="body">
      <Transition name="ui-popover" @before-enter="interaction.restore" @before-leave="interaction.suspend" @after-leave="interaction.restore" @leave-cancelled="interaction.restore">
        <div
          v-if="open"
          :id="menuId"
          ref="menuRef"
          role="menu"
          :inert="!open || disabled"
          class="md-menu__surface"
          :data-placement="floating.placement.value"
          :style="floating.style.value"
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
            :data-testid="`${testId}-item-${item.key}`"
            :tabindex="index === activeIndex ? 0 : -1"
            :disabled="item.disabled"
            @focus="activeIndex = index"
            @pointermove="focusItem(index)"
            @click="choose(index)"
          >
            <UIcon v-if="item.icon" :name="item.icon" class="md-menu__item-icon" aria-hidden="true" />
            <span class="md-menu__item-label">{{ item.label }}</span>
          </button>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.md-menu {
  position: relative;
  display: inline-flex;
}

/*
 * 触发按钮的基础样式放进 components 层：调用方经 triggerClass 给的 Tailwind 工具类在 utilities 层，
 * 层靠后的才压得过。写成普通（未分层）的 scoped 规则时，未分层样式的优先级高于任何层，
 * rounded-full、text-*、hover:bg-* 全都不生效——触发按钮一直是 8px 圆角、颜色跟着父元素走。
 * 同时前置声明完整级联层顺序，避免本组件样式早于 main.css 加载时将 components 层注册到 base 之前。
 */
@layer theme, base, components, utilities;
@layer components {
  .md-menu__trigger {
    display: inline-flex;
    min-width: 0;
    align-items: center;
    justify-content: center;
    border-radius: var(--md-sys-shape-small);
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
}

.md-menu__surface {
  z-index: 90;
  display: grid;
  width: max-content;
  min-width: 200px;
  overflow-y: auto;
  overscroll-behavior: contain;
  border-radius: var(--md-sys-shape-medium);
  background: var(--md-sys-color-surface-container-high);
  padding: 4px;
  color: var(--md-sys-color-on-surface);
  box-shadow: 0 4px 16px rgb(0 0 0 / 16%);
}

.md-menu__item {
  display: flex;
  min-height: 42px;
  align-items: center;
  gap: 12px;
  border-radius: var(--md-sys-shape-small);
  padding: 0 12px;
  color: inherit;
  font: inherit;
  font-size: 0.875rem;
  text-align: left;
  cursor: pointer;
}

@media (pointer: coarse) {
  .md-menu__item {
    min-height: 48px;
  }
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
</style>
