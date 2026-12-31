<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from '#imports'
import { useViewportPinnedBar } from '../../../composables/ui/useViewportPinnedBar'
import { useScrollPaddingOffset } from '../../../composables/ui/useScrollPadding'

interface RevisionStatus {
  canSave: boolean
  changedCount: number
  missingNote: boolean
  blockReason: string
}

defineProps<{
  title: string
  backLabel: string
  titleTestId: string
  backTestId: string
  editing?: boolean
  busy?: boolean
  editorStatus?: RevisionStatus
  saveTestId?: string
}>()

const emit = defineEmits<{ back: [], focusNote: [], save: [] }>()
const { t } = useI18n()
const EDITOR = 'admin.content.review.moderatorEditor'
const toolbar = ref<HTMLElement | null>(null)
const spacer = ref<HTMLElement | null>(null)
const { isPinned, pinnedStyle, spacerStyle } = useViewportPinnedBar(toolbar, spacer, { fullBleed: true })
useScrollPaddingOffset(toolbar)

// Material Web 会尝试聚焦首个未禁用的菜单项，桌面端需移除已在工具栏展示的操作。
const compactActions = ref(false)
let viewport: MediaQueryList | undefined

function syncActions() {
  compactActions.value = viewport?.matches ?? false
}

onMounted(() => {
  viewport = window.matchMedia?.('(max-width: 780px)')
  viewport?.addEventListener('change', syncActions)
  syncActions()
})
onBeforeUnmount(() => viewport?.removeEventListener('change', syncActions))
</script>

<!-- Material Web components use native named slots. -->
<template>
  <div
    v-show="isPinned"
    ref="spacer"
    data-viewport-pinned-spacer="true"
    aria-hidden="true"
    class="pointer-events-none w-full"
    :style="spacerStyle"
  />
  <header
    ref="toolbar"
    class="review-toolbar"
    data-testid="review-toolbar"
    :data-viewport-pinned="isPinned ? 'true' : undefined"
    :data-viewport-pinned-bleed="isPinned ? 'true' : undefined"
    :style="pinnedStyle"
  >
    <div class="review-toolbar__leading">
      <md-icon-button
        type="button"
        class="review-toolbar__back shrink-0"
        :data-testid="backTestId"
        :aria-label="editing ? t(`${EDITOR}.cancel`) : backLabel"
        :disabled="(editing && busy) || undefined"
        @click="emit('back')"
      >
        <UIcon name="i-lucide-arrow-left" class="size-5" />
      </md-icon-button>
      <h2 class="review-toolbar__title" :data-testid="titleTestId" :title="title">
        {{ title }}
      </h2>
    </div>
    <template v-if="editing">
      <md-text-button
        v-if="editorStatus?.changedCount && editorStatus.missingNote"
        type="button"
        class="toolbar-note-prompt"
        data-testid="review-toolbar-fill-note"
        :aria-label="t(`${EDITOR}.inspector.fillNotePrompt`)"
        :disabled="busy || undefined"
        @click="emit('focusNote')"
      >
        <UIcon slot="icon" name="i-lucide-notebook-pen" class="size-4" />
        <template v-if="compactActions">
          {{ t(`${EDITOR}.inspector.fillNoteShort`) }}
        </template>
        <template v-else>
          {{ t(`${EDITOR}.inspector.changedSummary`, { count: editorStatus.changedCount }) }} · {{ t(`${EDITOR}.inspector.fillNotePrompt`) }}
        </template>
      </md-text-button>
      <span v-else-if="editorStatus?.changedCount" class="toolbar-change-badge" data-testid="review-toolbar-changed-badge">
        {{ t(`${EDITOR}.inspector.changedSummary`, { count: editorStatus.changedCount }) }}
      </span>
      <div class="review-toolbar__editor-actions" data-testid="review-toolbar-editor-actions">
        <md-outlined-button type="button" data-testid="review-toolbar-cancel" :disabled="busy || undefined" @click="emit('back')">
          {{ t(`${EDITOR}.cancel`) }}
        </md-outlined-button>
        <md-filled-button
          type="button"
          :data-testid="saveTestId || 'review-toolbar-save'"
          :disabled="!editorStatus?.canSave || busy || undefined"
          :title="editorStatus?.blockReason || undefined"
          @click="emit('save')"
        >
          <UIcon slot="icon" name="i-lucide-save" class="size-4" />
          {{ t(`${EDITOR}.save`) }}
        </md-filled-button>
      </div>
    </template>
    <slot v-else :compact-actions="compactActions" />
  </header>
</template>

<style scoped>
/* 静止态直接融入白色/深色主画布（无独立胶囊背景框）；
   吸顶后通栏铺满 .app-content，并将毛玻璃与向下漫射底影挂载到伪元素上，
   避免宿主产生 backdrop-filter/transform 包含块而偏移内部 fixed 菜单。 */
.review-toolbar {
  --toolbar-shadow-near: rgb(15 23 42 / 0.065);
  --toolbar-shadow-mid: rgb(15 23 42 / 0.02);
  position: sticky;
  top: -1.25rem;
  z-index: 32;
  display: flex;
  min-width: 0;
  min-height: 54px;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 0;
  background: transparent;
}

:global(.dark) .review-toolbar {
  --toolbar-shadow-near: rgb(0 0 0 / 0.42);
  --toolbar-shadow-mid: rgb(0 0 0 / 0.14);
}

.review-toolbar::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  opacity: 0;
  border-radius: inherit;
  background-color: var(--md-sys-color-surface);
  border-bottom: 1px solid rgba(128, 122, 138, 0.2);
  transition: opacity 180ms var(--md-motion-emphasized);
}

@supports (color: color-mix(in srgb, #000, #fff)) and ((backdrop-filter: blur(16px)) or (-webkit-backdrop-filter: blur(16px))) {
  .review-toolbar::before {
    background-color: color-mix(in srgb, var(--md-sys-color-surface) 84%, transparent);
    border-bottom-color: color-mix(in srgb, var(--md-sys-color-outline-variant) 44%, transparent);
    -webkit-backdrop-filter: blur(16px) saturate(140%);
    backdrop-filter: blur(16px) saturate(140%);
  }
}

.review-toolbar::after {
  content: '';
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  height: 14px;
  pointer-events: none;
  opacity: 0;
  background: linear-gradient(
    180deg,
    var(--toolbar-shadow-near) 0%,
    var(--toolbar-shadow-mid) 45%,
    transparent 100%
  );
  transition: opacity 180ms var(--md-motion-emphasized);
}

.review-toolbar[data-viewport-pinned="true"] {
  padding-inline: 1rem;
}

.review-toolbar[data-viewport-pinned="true"]::before,
.review-toolbar[data-viewport-pinned="true"]::after {
  opacity: 1;
}

@media (min-width: 640px) {
  .review-toolbar[data-viewport-pinned="true"] {
    padding-inline: 1.25rem;
  }
}

@media (min-width: 1024px) {
  .review-toolbar[data-viewport-pinned="true"] {
    padding-inline: 2rem;
    border-top-left-radius: 1rem;
  }
}

.review-toolbar__leading {
  display: flex;
  min-width: 0;
  flex: 1 1 auto;
  align-items: center;
  gap: 6px;
}

.review-toolbar__back {
  margin-inline-start: -8px;
}

.review-toolbar__title {
  min-width: 0;
  overflow: hidden;
  margin: 0;
  padding-bottom: 1px;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.45;
}

.toolbar-note-prompt {
  --md-text-button-container-height: 34px;
  --md-text-button-label-text-size: 12.5px;
}

.toolbar-change-badge {
  border-radius: 9999px;
  padding: 4px 11px;
  font-size: 12px;
  font-weight: 700;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

:slotted(.review-toolbar__desktop-actions),
:slotted(.review-toolbar__decision),
.review-toolbar__editor-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
}

:slotted(.review-toolbar__decision--divided) {
  padding-left: 10px;
  border-left: 1px solid var(--md-sys-color-outline-variant);
}

:slotted(.review-toolbar__menu-host) {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  margin-inline-end: -6px;
}

@media (max-width: 780px) {
  .review-toolbar {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    min-height: 50px;
    gap: 8px 6px;
    padding-block: 6px;
  }

  :slotted(.review-toolbar__desktop-actions) {
    display: none;
  }

  :slotted(.review-toolbar__menu-host) {
    grid-column: 3;
    grid-row: 1;
  }

  .review-toolbar__title {
    display: -webkit-box;
    white-space: normal;
    text-wrap: balance;
    overflow-wrap: anywhere;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    font-size: 15px;
  }

  .toolbar-note-prompt,
  .toolbar-change-badge {
    grid-column: 2 / -1;
    grid-row: 1;
  }

  :slotted(.review-toolbar__decision),
  .review-toolbar__editor-actions {
    grid-column: 1 / -1;
    grid-row: 2;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    width: 100%;
    padding: 8px 0 2px;
    border-left: none;
    border-top: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 38%, transparent);
  }
}

@media (width < 640px) {
  .review-toolbar {
    top: -1rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .review-toolbar::before,
  .review-toolbar::after {
    transition: none;
  }
}
</style>
