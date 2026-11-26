<script setup lang="ts">
/**
 * 右侧滑出抽屉（无外圆角直边贴合）：保留背后列表上下文与滚动位置，支持遮罩点击、Esc 关闭与焦点锁定。
 *
 * 层级设在 z-55（高于侧栏/顶栏 z-50，低于居中 ModalDialog 的 z-60），以便在抽屉内继续弹出二次确认或表单对话框。
 */
import { nextTick, ref, watch } from 'vue'
import IconButton from './IconButton.vue'
import { useReducedMotion } from '../../composables/ui/useReducedMotion'
import { UI_TRANSITION_MS } from '../../utils/ui-motion'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  open: boolean
  title: string
  subtitle?: string
  icon?: string
  /** 桌面端抽屉最大宽度，默认 38rem；移动端自动铺满全宽。 */
  maxWidth?: string
  closeLabel?: string
  closeTestId?: string
}>(), {
  subtitle: '',
  icon: '',
  maxWidth: '38rem',
  closeLabel: '',
  closeTestId: 'side-sheet-close'
})

const emit = defineEmits<{ close: [] }>()

const reducedMotion = useReducedMotion()
const panel = ref<HTMLElement | null>(null)
let returnFocusTo: HTMLElement | null = null

const materialControls = [
  'md-icon-button', 'md-filled-icon-button', 'md-filled-tonal-icon-button', 'md-outlined-icon-button',
  'md-text-button', 'md-filled-button', 'md-filled-tonal-button', 'md-elevated-button', 'md-outlined-button',
  'md-filled-text-field', 'md-outlined-text-field', 'md-filled-select', 'md-outlined-select',
  'md-checkbox', 'md-radio', 'md-switch', 'md-slider', 'md-assist-chip', 'md-filter-chip'
].join(',')

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    emit('close')
    return
  }
  const element = panel.value
  if (!element || event.key !== 'Tab') return
  const controls = [...element.querySelectorAll<HTMLElement>(`a[href], button, input, select, textarea, summary, [tabindex], ${materialControls}`)]
    .filter(control => (
      (control.tabIndex >= 0 || (control.matches(materialControls) && !control.hasAttribute('tabindex')))
      && !control.hasAttribute('disabled') && !control.closest('[inert]') && control.getClientRects().length > 0
    ))
  const first = controls[0]
  const last = controls.at(-1)
  const active = document.activeElement
  if (!first || !last) {
    event.preventDefault()
    element.focus()
  } else if (event.shiftKey && (active === first || active === element)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && (active === last || active === element)) {
    event.preventDefault()
    first.focus()
  }
}

watch(() => props.open, async (open) => {
  if (typeof document === 'undefined') return
  if (open) {
    const active = document.activeElement
    returnFocusTo = active instanceof HTMLElement && active !== document.body ? active : null
    await nextTick()
    if (!props.open) return
    if (panel.value && !panel.value.contains(document.activeElement)) {
      panel.value.focus({ preventScroll: true })
    }
    return
  }
  const target = returnFocusTo
  returnFocusTo = null
  const active = document.activeElement
  const lost = !active || active === document.body || (panel.value?.contains(active) ?? false)
  if (target?.isConnected && lost) target.focus({ preventScroll: true })
}, { immediate: true })
</script>

<template>
  <Teleport to="#teleports">
    <Transition name="side-sheet" appear :duration="reducedMotion ? UI_TRANSITION_MS.reduced : UI_TRANSITION_MS.dialog">
      <div
        v-if="open"
        class="side-sheet__scrim"
        @click.self="emit('close')"
        @keydown="handleKeydown"
      >
        <aside
          ref="panel"
          v-bind="$attrs"
          class="side-sheet"
          role="dialog"
          aria-modal="true"
          :aria-label="title"
          tabindex="-1"
          :style="{ '--sheet-max-width': maxWidth }"
        >
          <header class="side-sheet__header">
            <UIcon v-if="icon" :name="icon" class="size-5 shrink-0 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            <div class="min-w-0 flex-1">
              <slot name="title">
                <h2 class="truncate text-base font-bold text-[var(--md-sys-color-on-surface)]">{{ title }}</h2>
                <p v-if="subtitle" class="truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ subtitle }}</p>
              </slot>
            </div>
            <div class="flex shrink-0 items-center gap-1">
              <slot name="headerActions" />
              <IconButton
                :data-testid="closeTestId"
                :label="closeLabel || title"
                variant="standard"
                icon="i-lucide-x"
                @click="emit('close')"
              />
            </div>
          </header>

          <div class="side-sheet__body">
            <slot />
          </div>

          <footer v-if="$slots.footer" class="side-sheet__footer">
            <slot name="footer" />
          </footer>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.side-sheet__scrim {
  position: fixed;
  inset: 0;
  z-index: 55;
  display: flex;
  justify-content: flex-end;
  background: color-mix(in srgb, var(--md-sys-color-scrim, #000) 36%, transparent);
}
.side-sheet {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: var(--sheet-max-width, 38rem);
  height: 100dvh;
  min-width: 0;
  overflow: hidden;
  border-radius: 0;
  background: var(--md-sys-color-surface-container-low);
  color: var(--md-sys-color-on-surface);
  border-left: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 65%, transparent);
  box-shadow: -10px 0 28px rgb(0 0 0 / 16%);
}
.side-sheet:focus {
  outline: none;
}
.side-sheet__header {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.75rem;
  padding: 0.875rem 1.25rem;
  border-bottom: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent);
  background: var(--md-sys-color-surface-container-lowest);
}
.side-sheet__body {
  flex: 1;
  min-height: 0;
  min-width: 0;
  overflow-y: auto;
  padding: 1.25rem;
}
.side-sheet__footer {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 0.875rem 1.25rem;
  border-top: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent);
  background: var(--md-sys-color-surface-container-lowest);
}

.side-sheet-enter-active {
  transition: opacity var(--ui-duration-standard) var(--md-motion-emphasized-decelerate);
}
.side-sheet-leave-active {
  transition: opacity var(--ui-duration-exit) var(--md-motion-emphasized-accelerate);
}
.side-sheet-enter-active .side-sheet {
  transition: transform var(--ui-duration-enter) var(--md-motion-emphasized-decelerate);
}
.side-sheet-leave-active .side-sheet {
  transition: transform var(--ui-duration-exit) var(--md-motion-emphasized-accelerate);
}
.side-sheet-enter-from,
.side-sheet-leave-to {
  opacity: 0;
}
.side-sheet-enter-from .side-sheet,
.side-sheet-leave-to .side-sheet {
  transform: translateX(100%);
}

@media (prefers-reduced-motion: reduce) {
  .side-sheet-enter-active,
  .side-sheet-leave-active,
  .side-sheet-enter-active .side-sheet,
  .side-sheet-leave-active .side-sheet {
    transition: opacity var(--ui-duration-reduced) linear;
  }
  .side-sheet-enter-from .side-sheet,
  .side-sheet-leave-to .side-sheet {
    transform: none;
  }
}
</style>
