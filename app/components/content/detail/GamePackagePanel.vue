<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { GamePackageView } from '../../../features/content/model/game-detail'

const props = defineProps<{ packages: GamePackageView[] }>()
const emit = defineEmits<{ (e: 'download', item: GamePackageView): void }>()
const { t } = useI18n()

function platformLabel(value: string): string {
  const key = value.toUpperCase()
  const known = ['WINDOWS', 'MACOS', 'LINUX', 'ANDROID', 'IOS', 'WEB', 'OTHER']
  return known.includes(key) ? t(`game.detail.platforms.${key}`) : value
}
function sizeLabel(value: number): string {
  if (!value) return ''
  const units = ['B', 'KB', 'MB', 'GB']
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1)
  return `${(value / 1024 ** index).toFixed(index > 1 ? 1 : 0)} ${units[index]}`
}
const packageCount = computed(() => t('game.detail.packages.count', { count: props.packages.length }))
</script>

<!-- Material Web exposes its leading icon through the native Web Component slot attribute. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section id="game-downloads" data-testid="game-package-panel" class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5 sm:p-6">
    <div class="flex items-start gap-3">
      <span class="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]"><UIcon name="i-lucide-download" class="size-5" /></span>
      <div class="min-w-0"><h2 class="text-lg font-semibold text-[var(--md-sys-color-on-surface)]">{{ t('game.detail.packages.title') }}</h2><p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ packageCount }}</p></div>
    </div>
    <div v-if="packages.length" class="mt-5 space-y-3">
      <article v-for="item in packages" :key="item.id" data-testid="game-package-item" class="flex flex-col gap-4 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface)] p-4 sm:flex-row sm:items-center">
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2"><span class="font-semibold text-[var(--md-sys-color-on-surface)]">{{ platformLabel(item.platform) }}</span><span v-if="item.architecture && item.architecture !== 'ANY'" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ item.architecture }}</span><span v-if="item.versionName" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">v{{ item.versionName }}</span></div>
          <p v-if="item.fileName" class="mt-1 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ item.fileName }}</p>
          <p v-if="sizeLabel(item.byteSize)" class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ sizeLabel(item.byteSize) }}</p>
        </div>
        <md-filled-tonal-button data-testid="game-package-download" :aria-label="t('game.detail.packages.downloadPlatform', { platform: platformLabel(item.platform) })" @click="emit('download', item)"><UIcon slot="icon" name="i-lucide-download" />{{ t('game.detail.packages.download') }}</md-filled-tonal-button>
      </article>
    </div>
    <p v-else class="mt-5 text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('game.detail.packages.empty') }}</p>
    <p class="mt-4 flex items-start gap-2 text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]"><UIcon name="i-lucide-shield-check" class="mt-0.5 size-4 shrink-0" />{{ t('game.detail.packages.notice') }}</p>
  </section>
</template>
