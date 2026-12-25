<script setup lang="ts">
/**
 * 右侧滑出抽屉（无外圆角直边贴合）：保留背后列表上下文与滚动位置，支持遮罩点击、Esc 关闭与焦点锁定。
 *
 * 层级设在 z-55（高于侧栏/顶栏 z-50，低于居中 ModalDialog 的 z-60），以便在抽屉内继续弹出二次确认或表单对话框。
 */
import { nextTick, ref, watch } from 'vue'
import IconButton from './IconButton.vue'
import { useReducedMotion } from '../../composables/ui/useReducedMotion'
import { UI_TRANSITION_MS } from '../../utils/uiMotion'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  open: boolean
  title: string
  subtitle?: string
  icon?: string
  /** 桌面端抽屉最大宽度，默认 38rem；移动端自动铺满全宽。 */
  maxWidth?: string
  /** 内容自带间距时允许封面等媒体贴合抽屉边缘。 */
  flush?: boolean
  /** 使用带返回操作的应用栏，正文滚动时抬高栏面。 */
  appBar?: boolean
  closeLabel?: string
  closeTestId?: string
}>(), {
  subtitle: '',
  icon: '',
  maxWidth: '38rem',
  flush: false,
  appBar: false,
  closeLabel: '',
  closeTestId: 'side-sheet-close'
})

const emit = defineEmits<{ close: [] }>()

const reducedMotion = useReducedMotion()
const panel = ref<HTMLElement | null>(null)
const scrolled = ref(false)
let returnFocusTo: HTMLElement | null = null

const materialControls = [
  'md-icon-button', 'md-filled-icon-button', 'md-filled-tonal-icon-button', 'md-outlined-icon-button',
  'md-text-button', 'md-filled-button', 'md-filled-tonal-button', 'md-elevated-button', 'md-outlined-button',
  'md-filled-text-field', 'md-outlined-text-field', 'md-filled-select', 'md-outlined-select',
  'md-checkbox', 'md-radio', 'md-switch', 'md-slider', 'md-assist-chip', 'md-filter-chip'
].join(',')

function handleScroll(event: Event) {
  if (props.appBar) scrolled.value = (event.currentTarget as HTMLElement).scrollTop > 0
}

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
    scrolled.value = false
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
          :class="{ 'side-sheet--flush': flush }"
          role="dialog"
          aria-modal="true"
          :aria-label="title"
          tabindex="-1"
          :style="{ '--sheet-max-width': maxWidth }"
        >
          <header class="side-sheet__header" :class="{ 'side-sheet__header--app-bar': appBar, 'side-sheet__header--raised': appBar && scrolled }">
            <IconButton
              v-if="appBar"
              :data-testid="closeTestId"
              :label="closeLabel || title"
              :title="closeLabel || title"
              variant="standard"
              class="side-sheet__back"
              @click="emit('close')"
            >
              <UIcon name="i-lucide-arrow-left" class="size-6" aria-hidden="true" />
            </IconButton>
            <UIcon v-else-if="icon" :name="icon" class="size-5 shrink-0 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            <div class="min-w-0 flex-1">
              <slot name="title">
                <h2 class="truncate text-[var(--md-sys-color-on-surface)]" :class="appBar ? 'text-xl font-normal' : 'text-base font-bold'">{{ title }}</h2>
                <p v-if="subtitle" class="truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ subtitle }}</p>
              </slot>
            </div>
            <div v-if="!appBar || $slots.headerActions" class="flex shrink-0 items-center gap-1">
              <slot name="headerActions" />
              <IconButton
                v-if="!appBar"
                :data-testid="closeTestId"
                :label="closeLabel || title"
                variant="standard"
                icon="i-lucide-x"
                @click="emit('close')"
              />
            </div>
          </header>

          <div class="side-sheet__body" @scroll.passive="handleScroll">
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
.side-sheet__header--app-bar {
  z-index: 1;
  min-height: 4rem;
  padding: 0.5rem 1rem 0.5rem 0.25rem;
  border-bottom: 0;
  background: var(--md-sys-color-surface-container-low);
  transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized), box-shadow var(--ui-duration-fast) var(--md-motion-emphasized);
}
.side-sheet__header--raised {
  background: var(--md-sys-color-surface-container);
  box-shadow: 0 1px 3px color-mix(in srgb, var(--md-sys-color-scrim) 16%, transparent);
}
.side-sheet__back {
  width: 3rem;
  height: 3rem;
  color: var(--md-sys-color-on-surface);
}
.side-sheet__body {
  flex: 1;
  min-height: 0;
  min-width: 0;
  overflow-y: auto;
  padding: 1.25rem;
}
.side-sheet--flush {
  padding-block: env(safe-area-inset-top) env(safe-area-inset-bottom);
}
.side-sheet--flush .side-sheet__body {
  padding: 0;
  overscroll-behavior-y: contain;
  scrollbar-width: none;
}
.side-sheet--flush .side-sheet__body::-webkit-scrollbar {
  display: none;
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
  .side-sheet__header--app-bar {
    transition: none;
  }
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
