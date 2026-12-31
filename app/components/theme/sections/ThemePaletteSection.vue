<script setup lang="ts">
/**
 * 配色：选主色（快捷色板、取色器或直接写），需要的话再定辅助色、点缀色、底色倾向与对比度。
 * 浅色、深色两套配色由种子色推出来，下面实时画出几个主要角色的样子。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import ThemeColorField from '../ThemeColorField.vue'
import ThemeOptionChips from '../ThemeOptionChips.vue'
import { themeColors } from '../../../features/theme/model/palette'
import { PALETTE_SEEDS } from '../../../features/theme/model/presets'
import { CONTRASTS, type Contrast, type ThemePalette } from '../../../features/theme/model/settings'

const palette = defineModel<ThemePalette | null>('palette', { required: true })

const { t } = useI18n()

const contrastOptions = computed(() => CONTRASTS.map(value => ({ value, label: t(`theme.palette.contrasts.${value}`) })))
const colors = computed(() => (palette.value ? themeColors(palette.value) : null))
const PREVIEW_ROLES = ['primary', 'primary-container', 'secondary-container', 'tertiary', 'surface-container'] as const

function pickSeed(primary: string) {
  palette.value = palette.value ? { ...palette.value, primary } : { primary, secondary: null, tertiary: null, neutral: null, contrast: 'STANDARD' }
}

function update<K extends keyof ThemePalette>(key: K, value: ThemePalette[K]) {
  if (palette.value) palette.value = { ...palette.value, [key]: value }
}
</script>

<template>
  <section data-testid="theme-palette-section" class="space-y-5">
    <div class="space-y-2">
      <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
        {{ t('theme.palette.seeds') }}
      </p>
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          data-testid="theme-palette-site"
          :aria-pressed="palette === null"
          :aria-label="t('theme.palette.site')"
          :title="t('theme.palette.site')"
          :class="[
            'grid size-9 place-items-center rounded-full border-2 bg-[linear-gradient(135deg,#6750a4_50%,#d0bcff_50%)] transition',
            palette === null ? 'border-[var(--md-sys-color-on-surface)]' : 'border-transparent'
          ]"
          @click="palette = null"
        >
          <UIcon v-if="palette === null" name="i-lucide-check" class="size-4 text-white" aria-hidden="true" />
        </button>
        <button
          v-for="seed in PALETTE_SEEDS"
          :key="seed"
          type="button"
          :data-testid="`theme-palette-seed-${seed.slice(1)}`"
          :aria-pressed="palette?.primary === seed"
          :aria-label="seed"
          :title="seed"
          :style="{ backgroundColor: seed }"
          :class="[
            'grid size-9 place-items-center rounded-full border-2 transition',
            palette?.primary === seed ? 'border-[var(--md-sys-color-on-surface)]' : 'border-transparent'
          ]"
          @click="pickSeed(seed)"
        >
          <UIcon v-if="palette?.primary === seed" name="i-lucide-check" class="size-4 text-white" aria-hidden="true" />
        </button>
      </div>
      <p v-if="palette === null" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('theme.palette.siteHint') }}
      </p>
    </div>

    <template v-if="palette">
      <ThemeColorField
        :model-value="palette.primary"
        test-id="theme-palette-primary"
        :label="t('theme.palette.primary')"
        @update:model-value="value => value && update('primary', value)"
      />

      <details class="group space-y-3">
        <summary class="cursor-pointer text-sm font-medium text-[var(--md-sys-color-primary)]">
          {{ t('theme.palette.more') }}
        </summary>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('theme.palette.moreHint') }}
        </p>
        <ThemeColorField
          :model-value="palette.secondary"
          test-id="theme-palette-secondary"
          :label="t('theme.palette.secondary')"
          :auto-label="t('theme.palette.auto')"
          @update:model-value="value => update('secondary', value)"
        />
        <ThemeColorField
          :model-value="palette.tertiary"
          test-id="theme-palette-tertiary"
          :label="t('theme.palette.tertiary')"
          :auto-label="t('theme.palette.auto')"
          @update:model-value="value => update('tertiary', value)"
        />
        <ThemeColorField
          :model-value="palette.neutral"
          test-id="theme-palette-neutral"
          :label="t('theme.palette.neutral')"
          :auto-label="t('theme.palette.auto')"
          @update:model-value="value => update('neutral', value)"
        />
      </details>

      <div class="space-y-2">
        <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
          {{ t('theme.palette.contrast') }}
        </p>
        <ThemeOptionChips
          :model-value="palette.contrast"
          :options="contrastOptions"
          :label="t('theme.palette.contrast')"
          test-id-prefix="theme-palette-contrast"
          @update:model-value="(value: Contrast) => update('contrast', value)"
        />
      </div>

      <div v-if="colors" data-testid="theme-palette-preview" class="grid grid-cols-2 gap-2">
        <div
          v-for="mode in (['light', 'dark'] as const)"
          :key="mode"
          class="flex items-center gap-1 rounded-[var(--md-sys-shape-medium)] p-2"
          :style="{ backgroundColor: colors[mode].surface }"
        >
          <span
            v-for="role in PREVIEW_ROLES"
            :key="role"
            class="size-5 shrink-0 rounded-full"
            :style="{ backgroundColor: colors[mode][role] }"
          />
          <span class="ml-auto shrink-0 whitespace-nowrap pl-1 text-xs" :style="{ color: colors[mode]['on-surface'] }">{{ t(`theme.palette.modes.${mode}`) }}</span>
        </div>
      </div>
    </template>
  </section>
</template>
