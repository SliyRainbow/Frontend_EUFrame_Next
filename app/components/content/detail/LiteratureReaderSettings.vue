<script setup lang="ts">
import { useI18n } from '#imports'
import {
  READER_FONT_FAMILIES,
  READER_FONT_SIZES,
  READER_LINE_SPACINGS,
  READER_PAGE_WIDTHS,
  READER_THEMES,
  type LiteratureReaderPreferences,
  type ReaderFontFamily,
  type ReaderFontSize,
  type ReaderLineSpacing,
  type ReaderPageWidth,
  type ReaderTheme
} from '../../../features/content/model/literatureReaderPreferences'

defineProps<{
  preferences: LiteratureReaderPreferences
  isDefault: boolean
}>()

const emit = defineEmits<{
  update: [patch: Partial<LiteratureReaderPreferences>]
  reset: []
  close: []
}>()

const { t } = useI18n()

function selectFont(fontFamily: ReaderFontFamily) {
  emit('update', { fontFamily })
}

function selectSize(fontSize: ReaderFontSize) {
  emit('update', { fontSize })
}

function selectSpacing(lineSpacing: ReaderLineSpacing) {
  emit('update', { lineSpacing })
}

function selectWidth(pageWidth: ReaderPageWidth) {
  emit('update', { pageWidth })
}

function selectTheme(theme: ReaderTheme) {
  emit('update', { theme })
}
</script>

<template>
  <section
    id="literature-chapter-settings-panel"
    data-testid="literature-chapter-settings"
    aria-labelledby="literature-chapter-settings-title"
    class="reader-settings-panel w-full max-w-[19.5rem] rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-4 shadow-xl shadow-black/8 dark:shadow-black/40"
    @keydown.esc.stop.prevent="emit('close')"
  >
    <header class="mb-3 flex min-h-7 items-center justify-between gap-2">
      <h2 id="literature-chapter-settings-title" class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ t('literature.reader.settings.title') }}
      </h2>
      <button
        v-if="!isDefault"
        type="button"
        data-testid="literature-reader-reset"
        class="rounded-full px-2.5 py-1 text-xs font-medium text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-high)]"
        @click="emit('reset')"
      >
        {{ t('literature.reader.settings.reset') }}
      </button>
    </header>

    <div class="space-y-3 text-xs">
      <!-- 主题 -->
      <div class="space-y-1.5">
        <span class="block font-medium text-[var(--md-sys-color-on-surface-variant)]">{{ t('literature.reader.settings.theme') }}</span>
        <div class="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--md-sys-color-surface-container)] p-1">
          <button
            v-for="themeOpt in READER_THEMES"
            :key="themeOpt"
            type="button"
            :data-testid="`literature-reader-theme-${themeOpt}`"
            :aria-pressed="preferences.theme === themeOpt"
            class="reader-seg-btn gap-1.5"
            :class="{ 'is-active': preferences.theme === themeOpt }"
            @click="selectTheme(themeOpt)"
          >
            <span
              class="reader-theme-swatch"
              :class="`reader-theme-swatch--${themeOpt}`"
              aria-hidden="true"
            />
            <span>{{ t(`literature.reader.settings.themes.${themeOpt}`) }}</span>
          </button>
        </div>
      </div>

      <!-- 字体 -->
      <div class="space-y-1.5">
        <span class="block font-medium text-[var(--md-sys-color-on-surface-variant)]">{{ t('literature.reader.settings.fontFamily') }}</span>
        <div class="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--md-sys-color-surface-container)] p-1">
          <button
            v-for="font in READER_FONT_FAMILIES"
            :key="font"
            type="button"
            :data-testid="`literature-reader-font-${font}`"
            :aria-pressed="preferences.fontFamily === font"
            class="reader-seg-btn"
            :class="[
              { 'is-active': preferences.fontFamily === font },
              font === 'serif' ? 'font-serif' : 'font-sans'
            ]"
            @click="selectFont(font)"
          >
            {{ t(`literature.reader.settings.fonts.${font}`) }}
          </button>
        </div>
      </div>

      <!-- 字号 -->
      <div class="space-y-1.5">
        <span class="block font-medium text-[var(--md-sys-color-on-surface-variant)]">{{ t('literature.reader.settings.fontSize') }}</span>
        <div class="grid grid-cols-4 gap-1 rounded-xl bg-[var(--md-sys-color-surface-container)] p-1">
          <button
            v-for="size in READER_FONT_SIZES"
            :key="size"
            type="button"
            :data-testid="`literature-reader-size-${size}`"
            :aria-pressed="preferences.fontSize === size"
            class="reader-seg-btn"
            :class="{ 'is-active': preferences.fontSize === size }"
            @click="selectSize(size)"
          >
            {{ t(`literature.reader.settings.sizes.${size}`) }}
          </button>
        </div>
      </div>

      <!-- 行距 -->
      <div class="space-y-1.5">
        <span class="block font-medium text-[var(--md-sys-color-on-surface-variant)]">{{ t('literature.reader.settings.lineSpacing') }}</span>
        <div class="grid grid-cols-3 gap-1 rounded-xl bg-[var(--md-sys-color-surface-container)] p-1">
          <button
            v-for="spacing in READER_LINE_SPACINGS"
            :key="spacing"
            type="button"
            :data-testid="`literature-reader-spacing-${spacing}`"
            :aria-pressed="preferences.lineSpacing === spacing"
            class="reader-seg-btn"
            :class="{ 'is-active': preferences.lineSpacing === spacing }"
            @click="selectSpacing(spacing)"
          >
            {{ t(`literature.reader.settings.spacings.${spacing}`) }}
          </button>
        </div>
      </div>

      <!-- 版心宽度（仅宽屏可见） -->
      <div class="hidden space-y-1.5 lg:block">
        <span class="block font-medium text-[var(--md-sys-color-on-surface-variant)]">{{ t('literature.reader.settings.pageWidth') }}</span>
        <div class="grid grid-cols-3 gap-1 rounded-xl bg-[var(--md-sys-color-surface-container)] p-1">
          <button
            v-for="widthOpt in READER_PAGE_WIDTHS"
            :key="widthOpt"
            type="button"
            :data-testid="`literature-reader-width-${widthOpt}`"
            :aria-pressed="preferences.pageWidth === widthOpt"
            class="reader-seg-btn"
            :class="{ 'is-active': preferences.pageWidth === widthOpt }"
            @click="selectWidth(widthOpt)"
          >
            {{ t(`literature.reader.settings.widths.${widthOpt}`) }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.reader-seg-btn {
  display: inline-flex;
  min-height: 2rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.55rem;
  padding: 0.25rem 0.5rem;
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--md-sys-color-on-surface-variant);
  transition:
    background-color var(--ui-duration-fast, 160ms) var(--md-motion-emphasized),
    color var(--ui-duration-fast, 160ms) var(--md-motion-emphasized);
}
.reader-seg-btn:hover:not(.is-active) {
  color: var(--md-sys-color-on-surface);
}
.reader-seg-btn.is-active {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-weight: 600;
}
.reader-theme-swatch {
  display: inline-block;
  width: 0.75rem;
  height: 0.75rem;
  flex-shrink: 0;
  border-radius: 9999px;
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline) 45%, transparent);
}
.reader-theme-swatch--default {
  background: linear-gradient(135deg, var(--md-sys-color-surface) 50%, var(--md-sys-color-on-surface) 50%);
}
.reader-theme-swatch--sepia {
  background: #f4ecd8;
}
.reader-theme-swatch--warm {
  background: #fbf6ec;
}
.reader-theme-swatch--dark {
  background: #181a1f;
}
</style>
