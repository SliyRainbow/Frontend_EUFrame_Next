<script setup lang="ts">
/**
 * 文字与形状：字体（只在本机已装的系统字体里挑）、界面大小、圆角。
 * 每种字体都用它自己写一行示例，挑之前就看得出样子。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import ThemeOptionChips from '../ThemeOptionChips.vue'
import ThemeRangeField from '../ThemeRangeField.vue'
import { fontStack } from '../../../features/theme/model/style'
import { CORNERS, SCALE_RANGE, THEME_FONTS, type Corners, type ThemeFont } from '../../../features/theme/model/settings'
import { useRadiogroup } from '../../../composables/ui/useRadiogroup'

const font = defineModel<ThemeFont>('font', { required: true })
const scale = defineModel<number>('scale', { required: true })
const corners = defineModel<Corners>('corners', { required: true })

const { t } = useI18n()

const {
  radiogroupRef: fontRadiogroupRef,
  radiogroupAttrs: fontRadiogroupAttrs,
  optionAttrs: fontOptionAttrs,
  onKeydown: onFontKeydown
} = useRadiogroup<ThemeFont>({
  keys: THEME_FONTS,
  activeKey: font,
  onSelect: (option) => { font.value = option }
})

const cornerOptions = computed(() => CORNERS.map(value => ({ value, label: t(`theme.typography.corners.${value}`) })))
</script>

<template>
  <section data-testid="theme-typography-section" class="space-y-5">
    <div ref="fontRadiogroupRef" v-bind="fontRadiogroupAttrs" class="space-y-2" :aria-label="t('theme.typography.font')" @keydown="onFontKeydown">
      <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
        {{ t('theme.typography.font') }}
      </p>
      <button
        v-for="option in THEME_FONTS"
        :key="option"
        type="button"
        v-bind="fontOptionAttrs(option)"
        :data-testid="`theme-typography-font-${option.toLowerCase()}`"
        :class="[
          'flex w-full items-center justify-between gap-3 rounded-[var(--md-sys-shape-medium)] border px-3 py-2 text-left transition',
          font === option
            ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-secondary-container)]'
            : 'border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-high)]'
        ]"
        @click="font = option"
      >
        <span class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ t(`theme.typography.fonts.${option}`) }}</span>
        <span class="truncate text-base text-[var(--md-sys-color-on-surface-variant)]" :style="{ fontFamily: fontStack(option) ?? undefined }">
          {{ t('theme.typography.sample') }}
        </span>
      </button>
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('theme.typography.fontHint') }}
      </p>
    </div>

    <ThemeRangeField
      v-model="scale"
      test-id="theme-typography-scale"
      :label="t('theme.typography.scale')"
      :min="SCALE_RANGE.min"
      :max="SCALE_RANGE.max"
      :step="SCALE_RANGE.step"
      suffix="%"
    />

    <div class="space-y-2">
      <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
        {{ t('theme.typography.cornersLabel') }}
      </p>
      <ThemeOptionChips v-model="corners" :options="cornerOptions" :label="t('theme.typography.cornersLabel')" test-id-prefix="theme-typography-corners" />
    </div>
  </section>
</template>
