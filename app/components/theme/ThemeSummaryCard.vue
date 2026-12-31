<script setup lang="ts">
/**
 * 一份主题的样子，缩成一张卡片：浅色、深色两套配色的几个主要颜色，背景，字体与示例文字，
 * 以及布局上改了哪些。用户中心的「主题」页用它展示自己的主题。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import { themeColors } from '../../features/theme/model/palette'
import { patternLayer } from '../../features/theme/model/patterns'
import { fontStack } from '../../features/theme/model/style'
import type { ThemeSettings } from '../../features/theme/model/settings'

const props = defineProps<{ settings: ThemeSettings }>()

const { t } = useI18n()

/** 没设配色时按站点默认配色画（与 main.css 一致） */
const SITE_SWATCHES = {
  light: ['#4f378b', '#e8def8', '#7d5260', '#fef7ff'],
  dark: ['#d0bcff', '#4a4458', '#efb8c8', '#141218']
} as const

const swatches = computed(() => {
  const colors = props.settings.palette ? themeColors(props.settings.palette) : null
  if (!colors) return SITE_SWATCHES
  const pick = (mode: 'light' | 'dark') => ['primary', 'secondary-container', 'tertiary', 'surface'].map(role => colors[mode][role]!)
  return { light: pick('light'), dark: pick('dark') }
})

/** 背景的缩略样子；纯色背景就是浅色底色 */
const backdrop = computed(() => {
  const background = props.settings.background
  if (background.style === 'GRADIENT' && background.gradient) {
    return `linear-gradient(${background.gradient.angle}deg, ${background.gradient.from}, ${background.gradient.to})`
  }
  if (background.style === 'PATTERN' && background.pattern) {
    return `${patternLayer(background.pattern, swatches.value.light[0]!, 'light')}, ${swatches.value.light[3]}`
  }
  // 地址已过 isThemeImageUrl（不含引号、括号、空白）
  if (background.style === 'IMAGE' && background.image) return `url("${background.image.url}") center/cover no-repeat`
  return swatches.value.light[3]!
})

const layoutNotes = computed(() => {
  const { sidebar, topbar, home } = props.settings
  return [
    sidebar.order.length || sidebar.hidden.length ? t('theme.summary.sidebarArranged', { hidden: sidebar.hidden.length }) : null,
    sidebar.shortcuts.length ? t('theme.summary.shortcuts', { count: sidebar.shortcuts.length }) : null,
    topbar.hidden.length ? t('theme.summary.topbarHidden', { count: topbar.hidden.length }) : null,
    home.hero.display !== 'STANDARD' || home.hero.image || home.hero.title ? t('theme.summary.heroChanged') : null,
    home.feeds.order.length || home.feeds.hidden.length || home.feeds.initial ? t('theme.summary.feedsArranged') : null,
    home.columns !== 5 ? t('theme.summary.columns', { count: home.columns }) : null
  ].filter((note): note is string => note !== null)
})
</script>

<template>
  <div data-testid="theme-summary" class="overflow-hidden rounded-[var(--md-sys-shape-large)] bg-[var(--ef-content-card-surface)]">
    <div data-testid="theme-summary-backdrop" class="flex h-28 items-end gap-3 p-4" :style="{ background: backdrop }">
      <div
        v-for="mode in (['light', 'dark'] as const)"
        :key="mode"
        :data-testid="`theme-summary-swatches-${mode}`"
        class="flex items-center gap-1 rounded-full p-1.5 shadow-sm"
        :style="{ backgroundColor: swatches[mode][3] }"
      >
        <span v-for="(color, index) in swatches[mode].slice(0, 3)" :key="index" class="size-5 rounded-full" :style="{ backgroundColor: color }" />
      </div>
    </div>
    <dl class="grid gap-x-4 gap-y-2 p-4 text-sm sm:grid-cols-2">
      <div>
        <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('theme.summary.background') }}
        </dt>
        <dd>{{ t(`theme.background.styles.${settings.background.style}`) }}</dd>
      </div>
      <div>
        <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('theme.summary.font') }}
        </dt>
        <dd :style="{ fontFamily: fontStack(settings.font) ?? undefined }">
          {{ t(`theme.typography.fonts.${settings.font}`) }}
        </dd>
      </div>
      <div>
        <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('theme.summary.corners') }}
        </dt>
        <dd>{{ t(`theme.typography.corners.${settings.corners}`) }}</dd>
      </div>
      <div>
        <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('theme.summary.scale') }}
        </dt>
        <dd class="tabular-nums">
          {{ settings.scale }}%
        </dd>
      </div>
      <div class="sm:col-span-2">
        <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('theme.summary.layout') }}
        </dt>
        <dd data-testid="theme-summary-layout" class="mt-1 flex flex-wrap gap-1.5">
          <span
            v-for="note in (layoutNotes.length ? layoutNotes : [t('theme.summary.layoutDefault')])"
            :key="note"
            class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2.5 py-0.5 text-xs"
          >{{ note }}</span>
        </dd>
      </div>
    </dl>
  </div>
</template>
