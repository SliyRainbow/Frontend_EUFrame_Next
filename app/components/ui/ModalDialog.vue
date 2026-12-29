<script setup lang="ts">
/** Shared modal with viewport bounds, keyboard containment, and focus restoration. */
import { nextTick, ref, watch } from 'vue'
import IconButton from './IconButton.vue'
import { useReducedMotion } from '../../composables/ui/useReducedMotion'
import { UI_TRANSITION_MS } from '../../utils/uiMotion'

// Forward attributes to the dialog card rather than the Teleport root.
defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  open: boolean
  title: string
  icon?: string
  /** 卡片最大宽度，默认 28rem；表单较宽时可调。 */
  maxWidth?: string
  /** Whether to show a close button in the upper-right corner. */
  closable?: boolean
  /** 关闭按钮的无障碍名称。 */
  closeLabel?: string
  /** Hide the header for custom layouts; title remains the accessible label. */
  header?: boolean
  /** 是否渲染底部操作区；无底部按钮的弹窗可设为 `false` 以省略底部内边距。 */
  footer?: boolean
  /** 设为 `true` 时移除正文容器默认内边距，供分栏等自定义版式铺满内容区。 */
  flush?: boolean
}>(), {
  icon: '',
  maxWidth: '28rem',
  closable: false,
  closeLabel: '',
  header: true,
  footer: true,
  flush: false
})

const emit = defineEmits<{ close: [] }>()

/** 显式传入过渡时长令牌，确保卡片位移动画长于遮罩淡入时仍能完整执行完毕。 */
const reducedMotion = useReducedMotion()

const card = ref<HTMLElement | null>(null)
let returnFocusTo: HTMLElement | null = null

// Material hosts delegate focus into Shadow DOM and commonly have tabIndex -1
// without an explicit tabindex attribute. Include the host as a keyboard stop.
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
  const element = card.value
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
    // 若弹窗内部子控件已自动获取焦点，则保留其焦点状态。
    if (card.value && !card.value.contains(document.activeElement)) card.value.focus({ preventScroll: true })
    return
  }
  const target = returnFocusTo
  returnFocusTo = null
  // 仅当关闭时焦点仍滞留在弹窗内部或回落至 body 时恢复触发源焦点，避免覆盖外部主动接管的焦点目标。
  const active = document.activeElement
  const lost = !active || active === document.body || (card.value?.contains(active) ?? false)
  if (target?.isConnected && lost) target.focus({ preventScroll: true })
}, { immediate: true })
</script>

<template>
  <Teleport to="#teleports">
    <Transition name="modal-dialog" appear :duration="reducedMotion ? UI_TRANSITION_MS.reduced : UI_TRANSITION_MS.dialog">
      <div
        v-if="open"
        class="modal-dialog__scrim"
        @click.self="emit('close')"
        @keydown="handleKeydown"
      >
        <div
          ref="card"
          v-bind="$attrs"
          class="modal-dialog"
          role="dialog"
          aria-modal="true"
          :aria-label="title"
          tabindex="-1"
          :style="{ maxWidth }"
        >
          <header v-if="header" class="modal-dialog__header">
            <slot name="headerStart" />
            <UIcon v-if="icon" :name="icon" class="size-6 text-[var(--md-sys-color-primary)]" />
            <h2 class="modal-dialog__title">{{ title }}</h2>
            <slot name="headerActions" />
            <IconButton
              v-if="closable"
              class="modal-dialog__close"
              :label="closeLabel || title"
              variant="standard"
              icon="i-lucide-x"
              @click="emit('close')"
            />
          </header>
          <!-- 没有标题栏时关闭按钮浮在卡片右上角，仍然要给鼠标和读屏一个出口 -->
          <IconButton
            v-else-if="closable"
            class="modal-dialog__close modal-dialog__close--floating"
            :label="closeLabel || title"
            variant="standard"
            icon="i-lucide-x"
            @click="emit('close')"
          />

          <div class="modal-dialog__body" :class="{ 'modal-dialog__body--flush': flush }">
            <slot />
          </div>

          <footer v-if="footer && $slots.actions" class="modal-dialog__actions">
            <slot name="actions" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-dialog__scrim {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  place-items: center;
  padding: 1rem;
  background: color-mix(in srgb, var(--md-sys-color-scrim, #000) 45%, transparent);
}
.modal-dialog {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  /* 限制弹窗最大视口高度并将溢出滚动收敛在正文容器内，防止高内容裁切顶部区域 */
  max-height: min(90dvh, 48rem);
  /* 保持外层圆角裁切边界，确保分栏插槽背景与媒体贴合弹窗圆角 */
  overflow: hidden;
  border-radius: var(--md-sys-shape-extra-large, 1.75rem);
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface);
  box-shadow: 0 8px 32px rgb(0 0 0 / 24%);
}
/* 焦点是程序移进来的（为了 Esc 与读屏），卡片本身不是可操作的控件，不画焦点框 */
.modal-dialog:focus {
  outline: none;
}
.modal-dialog__header {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.75rem;
  padding: 1.5rem 1.5rem 0.375rem;
}
.modal-dialog__close {
  margin-left: auto;
}
.modal-dialog__close--floating {
  position: absolute;
  top: 0.75rem;
  right: 0.75rem;
  z-index: 1;
  margin-left: 0;
}
.modal-dialog__title {
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 1.125rem;
  font-weight: 700;
}
.modal-dialog__body {
  flex: 1;
  min-height: 0;
  min-width: 0;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 0.5rem 1.5rem 1rem;
}
/* 分栏版式：左右两栏自己贴边，内边距由栏内负责 */
.modal-dialog__body--flush {
  padding: 0;
}
.modal-dialog__actions {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 0.5rem 1.5rem 1.25rem;
}

/*
 * 开合过渡（MD3）：打开时遮罩淡入、卡片从略小略低处浮上来（emphasized decelerate，先快后稳）；
 * 关闭更短更利落（emphasized accelerate）。时长与脚本里的 TRANSITION_MS 保持一致。
 */
.modal-dialog-enter-active {
  transition: opacity var(--ui-duration-standard) var(--md-motion-emphasized-decelerate);
}
.modal-dialog-leave-active {
  transition: opacity var(--ui-duration-exit) var(--md-motion-emphasized-accelerate);
}
.modal-dialog-enter-active .modal-dialog {
  transition:
    transform var(--ui-duration-enter) var(--md-motion-emphasized-decelerate),
    opacity var(--ui-duration-standard) var(--md-motion-emphasized-decelerate);
}
.modal-dialog-leave-active .modal-dialog {
  transition:
    transform var(--ui-duration-exit) var(--md-motion-emphasized-accelerate),
    opacity var(--ui-duration-exit) var(--md-motion-emphasized-accelerate);
}
.modal-dialog-enter-from,
.modal-dialog-leave-to {
  opacity: 0;
}
.modal-dialog-enter-from .modal-dialog {
  opacity: 0;
  transform: translateY(24px) scale(0.96);
}
.modal-dialog-leave-to .modal-dialog {
  opacity: 0;
  transform: translateY(8px) scale(0.98);
}

@media (prefers-reduced-motion: reduce) {
  /* 减少动态效果：只留很短的淡入淡出，不做位移与缩放 */
  .modal-dialog-enter-active,
  .modal-dialog-leave-active,
  .modal-dialog-enter-active .modal-dialog,
  .modal-dialog-leave-active .modal-dialog {
    transition: opacity var(--ui-duration-reduced) linear;
  }
  .modal-dialog-enter-from .modal-dialog,
  .modal-dialog-leave-to .modal-dialog {
    transform: none;
  }
}
</style>
