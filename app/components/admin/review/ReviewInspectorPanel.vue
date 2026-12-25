<script setup lang="ts">
import SideSheet from '../../ui/SideSheet.vue'

defineOptions({ inheritAttrs: false })

defineProps<{
  embedded: boolean
  title: string
  closeLabel: string
  coverUrl: string
  coverLabel: string
  coverTestId: string
}>()

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ previewCover: [] }>()
</script>

<template>
  <component
    :is="embedded ? SideSheet : 'aside'"
    v-bind="embedded ? { open, title, closeLabel, maxWidth: 'min(400px, 94vw)', flush: true, appBar: true } : {}"
    @close="open = false"
  >
    <template v-if="embedded && $slots.headerActions" #headerActions>
      <slot name="headerActions" />
    </template>
    <div v-bind="$attrs" class="review-inspector" :class="{ 'review-inspector--embedded': embedded }">
      <div v-if="$slots.alerts" class="risk-banner">
        <slot name="alerts" />
      </div>
      <div class="inspector-sheet">
        <figure
          v-if="coverUrl"
          :data-testid="coverTestId"
          role="button"
          tabindex="0"
          :aria-label="coverLabel"
          class="inspector-cover-hero"
          @click="emit('previewCover')"
          @keydown.enter.prevent="emit('previewCover')"
          @keydown.space.prevent="emit('previewCover')"
        >
          <img loading="lazy" decoding="async" referrerpolicy="no-referrer" :src="coverUrl" :alt="coverLabel">
        </figure>
        <div class="inspector-body">
          <slot />
        </div>
      </div>
    </div>
  </component>
</template>

<style scoped>
.review-inspector {
  --inspector-gutter: 16px;
  --inspector-gap: 12px;
  --inspector-row-gap: 2px;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  gap: var(--inspector-gap);
}

.risk-banner {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
}

.review-inspector--embedded,
.review-inspector--embedded .risk-banner {
  gap: 0;
}

.review-inspector--embedded .risk-banner :deep(article) {
  border-radius: 0;
  padding-inline: var(--inspector-gutter);
}

.inspector-sheet {
  min-width: 0;
  overflow: hidden;
  border-radius: var(--md-sys-shape-extra-large, 24px);
  background: var(--md-sys-color-surface-container-low);
}

.review-inspector--embedded .inspector-sheet {
  border-radius: 0;
}

.inspector-cover-hero {
  position: relative;
  margin: 0;
  width: 100%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  cursor: zoom-in;
  background: var(--md-sys-color-surface-container);
}

.inspector-cover-hero:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: -2px;
}

.inspector-cover-hero img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 280ms var(--md-motion-emphasized-decelerate);
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .inspector-cover-hero:hover img {
    transform: scale(1.02);
  }
}

.inspector-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  gap: var(--inspector-gap);
  padding: 14px var(--inspector-gutter) 16px;
}

.inspector-body :deep(.inspector-header) {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.inspector-body :deep(.inspector-author) {
  display: flex;
  min-width: 0;
  flex: 1 1 auto;
  align-items: center;
  gap: 10px;
}

.inspector-body :deep(.inspector-header__badges) {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
}

.inspector-body :deep(.author-avatar) {
  display: grid;
  width: 38px;
  height: 38px;
  flex: none;
  place-items: center;
  overflow: hidden;
  border-radius: 50%;
  color: var(--md-sys-color-on-primary-container);
  background: var(--md-sys-color-primary-container);
  font-size: 13.5px;
  font-weight: 700;
}

.inspector-body :deep(.author-avatar img) {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.inspector-body :deep(.work-labels) {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 5px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.inspector-body :deep(.work-labels--stacked) {
  justify-content: flex-start;
}

.inspector-body :deep(.work-chip) {
  max-width: 100%;
  display: inline-flex;
  align-items: center;
  border-radius: 9999px;
  padding: 2px 9px;
  color: var(--md-sys-color-on-surface-variant);
  background: var(--md-sys-color-surface-container-high);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.45;
}

.inspector-body :deep(.work-chip--strong) {
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.inspector-body :deep(:where(.prop-list)) {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  gap: var(--inspector-row-gap);
  margin: 0;
}

.inspector-body :deep(.prop-list + .prop-list) {
  margin-block-start: var(--inspector-row-gap);
}

.inspector-body :deep(.prop-row) {
  display: flex;
  min-height: 32px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 3px 2px;
}

.inspector-body :deep(.prop-row--wrap) {
  align-items: flex-start;
  padding-top: 4px;
  padding-bottom: 4px;
}

.inspector-body :deep(.prop-row--stacked) {
  flex-direction: column;
  align-items: stretch;
  justify-content: flex-start;
  gap: 7px;
  margin-top: 4px;
  padding-top: 4px;
  padding-bottom: 2px;
}

.inspector-body :deep(.prop-row dt) {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 7px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 12px;
  font-weight: 500;
}

.inspector-body :deep(.prop-row--wrap dt) {
  min-height: 24px;
}

.inspector-body :deep(.prop-row__icon) {
  width: 14.5px;
  height: 14.5px;
  flex-shrink: 0;
  opacity: 0.78;
}

.inspector-body :deep(.prop-row__count) {
  display: inline-flex;
  min-width: 18px;
  height: 16px;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  padding: 0 5px;
  font-size: 10.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface-variant);
}

.inspector-body :deep(.prop-row dd) {
  margin: 0;
  min-width: 0;
  text-align: right;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--md-sys-color-on-surface);
  overflow-wrap: anywhere;
}

.inspector-body :deep(.prop-row--stacked dd) {
  text-align: left;
}

.inspector-body :deep(.prop-row .prop-row__muted) {
  color: var(--md-sys-color-outline);
  font-weight: 500;
}
</style>
