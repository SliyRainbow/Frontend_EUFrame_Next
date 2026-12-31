<script setup lang="ts">
/**
 * Material Design 3 / MDUI 2 modal bottom sheet tailored for mobile & tablet documentation
 * navigation and table-of-contents selection.
 */
import { nextTick, ref, watch } from 'vue'
import { useReducedMotion } from '../../composables/ui/useReducedMotion'
import { UI_TRANSITION_MS } from '../../utils/uiMotion'
import IconButton from '../ui/IconButton.vue'
import UIcon from '../ui/UIcon.vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  open: boolean
  title: string
  subtitle?: string
  icon?: string
  closeLabel: string
  testId?: string
}>(), {
  subtitle: '',
  icon: '',
  testId: 'documentation-mobile-sheet'
})

const emit = defineEmits<{ close: [] }>()

const reducedMotion = useReducedMotion()
const panel = ref<HTMLElement | null>(null)
const body = ref<HTMLElement | null>(null)
let returnFocusTo: HTMLElement | null = null

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    emit('close')
    return
  }
  const element = panel.value
  if (!element || event.key !== 'Tab') return
  const controls = [...element.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .filter(control => control.getClientRects().length > 0)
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
    const activeEntry = body.value?.querySelector<HTMLElement>('[aria-current="page"], [aria-current="location"], [data-active="true"]')
    activeEntry?.scrollIntoView({ block: 'nearest' })
    if (panel.value && !panel.value.contains(document.activeElement)) {
      panel.value.focus({ preventScroll: true })
    }
    return
  }
  const target = returnFocusTo
  returnFocusTo = null
  const active = document.activeElement
  const lost = !active || active === document.body || (panel.value?.contains(active) ?? false)
  if (target?.isConnected && lost) {
    target.focus({ preventScroll: true })
  }
}, { immediate: true })
</script>

<template>
  <Teleport to="#teleports">
    <Transition
      name="doc-mobile-sheet"
      appear
      :duration="reducedMotion ? UI_TRANSITION_MS.reduced : UI_TRANSITION_MS.dialog"
    >
      <div
        v-if="open"
        class="doc-mobile-sheet__scrim"
        @click.self="emit('close')"
        @keydown="handleKeydown"
      >
        <section
          ref="panel"
          v-bind="$attrs"
          :data-testid="testId"
          class="doc-mobile-sheet"
          role="dialog"
          aria-modal="true"
          :aria-label="title"
          tabindex="-1"
        >
          <div class="doc-mobile-sheet__handle" aria-hidden="true" />
          <header class="doc-mobile-sheet__header">
            <span v-if="icon" class="doc-mobile-sheet__icon" aria-hidden="true">
              <UIcon :name="icon" class="size-4" />
            </span>
            <div class="min-w-0 flex-1">
              <h2 class="truncate text-base font-bold text-[var(--md-sys-color-on-surface)]">
                {{ title }}
              </h2>
              <p v-if="subtitle" class="truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ subtitle }}
              </p>
            </div>
            <div class="flex shrink-0 items-center gap-1">
              <slot name="header-actions" />
              <IconButton
                icon="i-lucide-x"
                :label="closeLabel"
                :test-id="`${testId}-close`"
                @click="emit('close')"
              />
            </div>
          </header>
          <div ref="body" class="doc-mobile-sheet__body">
            <slot />
          </div>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.doc-mobile-sheet__scrim {
  position: fixed;
  inset: 0;
  z-index: 55;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgba(0, 0, 0, 0.42);
}

.doc-mobile-sheet {
  display: flex;
  width: 100%;
  max-width: 34rem;
  max-height: min(76dvh, 36rem);
  flex-direction: column;
  overflow: hidden;
  border-radius: var(--md-sys-shape-extra-large) var(--md-sys-shape-extra-large) 0 0;
  background: var(--md-sys-color-surface-container);
  color: var(--md-sys-color-on-surface);
  padding-bottom: env(safe-area-inset-bottom, 0px);
  outline: none;
  box-shadow: 0 -12px 36px -12px rgba(0, 0, 0, 0.24);
}

.doc-mobile-sheet__handle {
  width: 2rem;
  height: 0.25rem;
  flex-shrink: 0;
  margin: 0.625rem auto 0.125rem;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-outline-variant);
  opacity: 0.72;
}

.doc-mobile-sheet__header {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  padding: 0.375rem 0.75rem 0.625rem 1.125rem;
}

.doc-mobile-sheet__icon {
  display: grid;
  width: 2rem;
  height: 2rem;
  flex-shrink: 0;
  place-items: center;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}

.doc-mobile-sheet__body {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  padding: 0.25rem 0.875rem 1rem;
}

.doc-mobile-sheet-enter-active {
  transition: opacity 200ms var(--md-motion-emphasized-decelerate);
}
.doc-mobile-sheet-leave-active {
  transition: opacity 150ms var(--md-motion-emphasized-accelerate);
}
.doc-mobile-sheet-enter-active .doc-mobile-sheet {
  transition: transform 260ms var(--md-motion-emphasized-decelerate);
}
.doc-mobile-sheet-leave-active .doc-mobile-sheet {
  transition: transform 180ms var(--md-motion-emphasized-accelerate);
}
.doc-mobile-sheet-enter-from,
.doc-mobile-sheet-leave-to {
  opacity: 0;
}
.doc-mobile-sheet-enter-from .doc-mobile-sheet,
.doc-mobile-sheet-leave-to .doc-mobile-sheet {
  transform: translateY(100%);
}

@media (prefers-reduced-motion: reduce) {
  .doc-mobile-sheet-enter-active,
  .doc-mobile-sheet-leave-active {
    transition: opacity 120ms linear;
  }
  .doc-mobile-sheet-enter-active .doc-mobile-sheet,
  .doc-mobile-sheet-leave-active .doc-mobile-sheet {
    transition: none;
  }
  .doc-mobile-sheet-enter-from .doc-mobile-sheet,
  .doc-mobile-sheet-leave-to .doc-mobile-sheet {
    transform: none;
  }
}
</style>
