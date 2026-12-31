<script setup lang="ts">
/**
 * 「问问溯光」轻量级 MD3 指路与作品检索小浮窗。
 *
 * 采用单卡片克制布局（无多层嵌套页签）：初始态提供四枚高频快捷胶囊，输入后仅展示最新一轮简洁答复与最多 3 张作品直达卡，
 * 点击任意链接、按 Esc 或点击外部即刻收起，保持页面交互轻盈不臃肿。
 */
import { ref } from 'vue'
import { useI18n } from '#imports'
import type { MascotExchange } from '../../composables/mascot/useMascotCompanion'
import { useDialogFocusTrap } from '../../composables/ui/useDialogFocusTrap'

const props = withDefaults(defineProps<{
  open: boolean
  busy: boolean
  exchange: MascotExchange | null
  mascotName?: string
  siteName?: string
  returnFocusTo?: HTMLElement | null
}>(), {
  mascotName: '溯光',
  siteName: 'EUFrame',
  returnFocusTo: null
})

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'clear'): void
  (e: 'submit', query: string): void
  (e: 'chip', key: 'random' | 'upload' | 'market' | 'feedback'): void
  (e: 'navigate', to: string): void
}>()

const { t } = useI18n()
const draft = ref('')
const popoverEl = ref<HTMLElement | null>(null)
const inputEl = ref<HTMLInputElement | null>(null)

function handleSubmit() {
  const value = draft.value.trim()
  if (!value || props.busy) return
  emit('submit', value)
  draft.value = ''
}

const { handleKeydown } = useDialogFocusTrap({
  open: () => props.open,
  container: popoverEl,
  initialFocus: inputEl,
  fallbackFocus: () => props.returnFocusTo,
  trapTab: false,
  onClose: () => emit('close')
})
</script>

<template>
  <Transition name="mascot-popover">
    <section
      v-if="open"
      ref="popoverEl"
      data-testid="mascot-assistant-popover"
      class="mascot-popover"
      role="dialog"
      :aria-label="t('mascot.askTitle', { name: mascotName })"
      tabindex="-1"
      @keydown="handleKeydown"
    >
      <header class="mascot-popover__head">
        <div class="flex min-w-0 items-center gap-1.5">
          <span class="mascot-popover__badge">
            <UIcon name="i-lucide-hourglass" class="size-3.5" />
          </span>
          <h3 class="truncate text-sm font-bold">
            {{ t('mascot.askTitle', { name: mascotName }) }}
          </h3>
        </div>
        <div class="flex items-center gap-0.5">
          <button
            v-if="exchange"
            type="button"
            data-testid="mascot-assistant-clear"
            class="mascot-popover__icon-btn"
            :aria-label="t('mascot.askClear')"
            :title="t('mascot.askClear')"
            @click="emit('clear')"
          >
            <UIcon name="i-lucide-rotate-ccw" class="size-3.5" />
          </button>
          <button
            type="button"
            data-testid="mascot-assistant-close"
            class="mascot-popover__icon-btn"
            :aria-label="t('mascot.askClose')"
            :title="t('mascot.askClose')"
            @click="emit('close')"
          >
            <UIcon name="i-lucide-x" class="size-4" />
          </button>
        </div>
      </header>

      <div class="mascot-popover__body">
        <p v-if="busy" class="flex items-center gap-2 py-3 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <UIcon name="i-mdi-loading" class="size-4 animate-spin motion-reduce:animate-none text-[var(--md-sys-color-primary)]" />
          {{ t('mascot.searching') }}
        </p>

        <template v-else-if="exchange">
          <p class="mascot-popover__query">
            {{ exchange.query }}
          </p>
          <p data-testid="mascot-assistant-answer" class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface)]">
            {{ exchange.answer }}
          </p>

          <div v-if="exchange.resources.length" class="mt-2.5 space-y-1.5">
            <button
              v-for="item in exchange.resources"
              :key="item.to"
              type="button"
              data-testid="mascot-assistant-resource"
              class="mascot-popover__resource"
              @click="emit('navigate', item.to)"
            >
              <span class="mascot-popover__type">{{ item.typeLabel }}</span>
              <span class="min-w-0 flex-1 truncate text-[0.8125rem] font-semibold">{{ item.title }}</span>
              <UIcon name="i-lucide-arrow-up-right" class="size-4 shrink-0 opacity-65" />
            </button>
          </div>

          <div v-if="exchange.links.length" class="mt-2.5 flex flex-wrap gap-1.5">
            <button
              v-for="link in exchange.links"
              :key="link.to"
              type="button"
              data-testid="mascot-assistant-link"
              class="mascot-popover__chip mascot-popover__chip--primary"
              @click="emit('navigate', link.to)"
            >
              {{ link.label }}
              <UIcon name="i-lucide-chevron-right" class="size-3.5" />
            </button>
          </div>
        </template>

        <template v-else>
          <p class="text-[0.8125rem] leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('mascot.askIntro', { name: mascotName, site: siteName }) }}
          </p>
          <div class="mt-2.5 flex flex-wrap gap-1.5">
            <button type="button" data-testid="mascot-chip-random" class="mascot-popover__chip" @click="emit('chip', 'random')">
              <UIcon name="i-lucide-sparkles" class="size-3.5 text-[var(--md-sys-color-primary)]" />
              {{ t('mascot.chips.random') }}
            </button>
            <button type="button" data-testid="mascot-chip-upload" class="mascot-popover__chip" @click="emit('chip', 'upload')">
              <UIcon name="i-lucide-upload" class="size-3.5" />
              {{ t('mascot.chips.upload') }}
            </button>
            <button type="button" data-testid="mascot-chip-market" class="mascot-popover__chip" @click="emit('chip', 'market')">
              <UIcon name="i-lucide-shopping-bag" class="size-3.5" />
              {{ t('mascot.chips.market') }}
            </button>
            <button type="button" data-testid="mascot-chip-feedback" class="mascot-popover__chip" @click="emit('chip', 'feedback')">
              <UIcon name="i-lucide-message-square" class="size-3.5" />
              {{ t('mascot.chips.feedback') }}
            </button>
          </div>
        </template>
      </div>

      <form class="mascot-popover__form" @submit.prevent="handleSubmit">
        <input
          ref="inputEl"
          v-model="draft"
          data-testid="mascot-assistant-input"
          type="text"
          maxlength="120"
          :aria-label="t('mascot.askPlaceholder')"
          :placeholder="t('mascot.askPlaceholder')"
          class="mascot-popover__input"
        >
        <button
          type="submit"
          data-testid="mascot-assistant-send"
          class="mascot-popover__send"
          :disabled="!draft.trim() || busy"
          :aria-label="t('mascot.askSend')"
        >
          <UIcon name="i-lucide-arrow-up" class="size-4" aria-hidden="true" />
        </button>
      </form>
    </section>
  </Transition>
</template>

<style scoped>
.mascot-popover {
  display: flex;
  flex-direction: column;
  width: min(20.5rem, calc(100vw - 2rem));
  max-height: min(24rem, calc(100dvh - 7.5rem));
  overflow: hidden;
  border-radius: 1.5rem;
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 42%, transparent);
  background: color-mix(in srgb, var(--md-sys-color-surface-container-high) 94%, transparent);
  backdrop-filter: blur(22px);
  color: var(--md-sys-color-on-surface);
  box-shadow: 0 16px 40px -10px rgb(0 0 0 / 0.22);
  pointer-events: auto;
}
.mascot-popover:focus {
  outline: none;
}
.mascot-popover__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.75rem 0.75rem 0.625rem 1rem;
  border-bottom: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 30%, transparent);
}
.mascot-popover__badge {
  display: inline-grid;
  width: 1.5rem;
  height: 1.5rem;
  place-items: center;
  border-radius: 9999px;
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}
.mascot-popover__icon-btn {
  display: inline-grid;
  width: 1.75rem;
  height: 1.75rem;
  place-items: center;
  border-radius: 9999px;
  color: var(--md-sys-color-on-surface-variant);
  transition: background-color 150ms ease, color 150ms ease;
}
.mascot-popover__icon-btn:hover {
  background: color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent);
  color: var(--md-sys-color-on-surface);
}
.mascot-popover__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0.875rem 1rem;
}
.mascot-popover__query {
  display: inline-block;
  max-width: 100%;
  margin-bottom: 0.5rem;
  padding: 0.1875rem 0.625rem;
  border-radius: 9999px;
  background: color-mix(in srgb, var(--md-sys-color-primary-container) 55%, transparent);
  color: var(--md-sys-color-on-primary-container);
  font-size: 0.75rem;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mascot-popover__resource {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 0.5rem;
  padding: 0.4375rem 0.625rem;
  border-radius: 0.75rem;
  background: color-mix(in srgb, var(--md-sys-color-surface-container-lowest) 72%, transparent);
  text-align: start;
  transition: background-color 150ms ease, transform 150ms ease;
}
.mascot-popover__resource:hover {
  background: color-mix(in srgb, var(--md-sys-color-secondary-container) 65%, transparent);
}
.mascot-popover__type {
  flex-shrink: 0;
  border-radius: 9999px;
  background: var(--md-sys-color-secondary-container);
  padding: 0.0625rem 0.4375rem;
  color: var(--md-sys-color-on-secondary-container);
  font-size: 0.6875rem;
  font-weight: 600;
}
.mascot-popover__chip {
  display: inline-flex;
  align-items: center;
  gap: 0.3125rem;
  border-radius: 9999px;
  background: color-mix(in srgb, var(--md-sys-color-surface-container-lowest) 78%, transparent);
  padding: 0.375rem 0.75rem;
  color: var(--md-sys-color-on-surface);
  font-size: 0.8125rem;
  font-weight: 500;
  transition: background-color 150ms ease;
}
.mascot-popover__chip:hover {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}
.mascot-popover__chip--primary {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-weight: 600;
}
.mascot-popover__form {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 0.75rem 0.75rem;
  border-top: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 28%, transparent);
}
.mascot-popover__input {
  flex: 1;
  min-width: 0;
  height: 2.125rem;
  border-radius: 9999px;
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 50%, transparent);
  background: color-mix(in srgb, var(--md-sys-color-surface-container-lowest) 76%, transparent);
  padding-inline: 0.75rem;
  color: var(--md-sys-color-on-surface);
  font-size: 0.8125rem;
  outline: none;
  transition: border-color 150ms ease;
}
.mascot-popover__input:focus {
  border-color: var(--md-sys-color-primary);
}
.mascot-popover__send {
  display: inline-grid;
  width: 2.125rem;
  height: 2.125rem;
  flex-shrink: 0;
  place-items: center;
  border-radius: 9999px;
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
  transition: opacity 150ms ease, transform 150ms ease;
}
.mascot-popover__send:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.mascot-popover-enter-active,
.mascot-popover-leave-active {
  transition: opacity 180ms ease, transform 220ms var(--md-motion-emphasized);
  transform-origin: bottom left;
}
.mascot-popover-enter-from,
.mascot-popover-leave-to {
  opacity: 0;
  transform: translateY(0.5rem) scale(0.95);
}
@media (prefers-reduced-motion: reduce) {
  .mascot-popover-enter-active,
  .mascot-popover-leave-active { transition: none; }
}
</style>
