<script setup lang="ts">
/**
 * 自己现在的通行证：哪个分级、放开到哪、到什么时候、怎么来的。没有或已过期时说清楚现在能看什么。
 */
import { useI18n } from '#imports'
import type { MyPass } from '../../features/content-pass/model/content-pass'
import { methodLabel } from '../../features/content-pass/presentation/content-pass'
import { expiryLabel } from '../../features/system-shop/presentation/wallet-price'

defineProps<{ pass: MyPass | null }>()

const { t, locale } = useI18n()
</script>

<template>
  <section
    data-testid="content-pass-status"
    class="flex flex-wrap items-center gap-4 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5"
  >
    <div
      :class="[
        'grid size-12 shrink-0 place-items-center rounded-full',
        pass?.active
          ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
          : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
      ]"
    >
      <UIcon :name="pass?.active ? 'i-lucide-badge-check' : 'i-lucide-shield'" class="size-6" />
    </div>
    <div v-if="pass" class="min-w-0 flex-1 space-y-0.5">
      <p class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ pass.name || t('contentPass.status.title') }}
        <span
          data-testid="content-pass-status-badge"
          :class="[
            'ml-2 rounded-full px-2 py-0.5 text-xs font-medium',
            pass.active
              ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
              : 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]'
          ]"
        >{{ pass.active ? t('contentPass.status.active') : t('contentPass.status.expired') }}</span>
      </p>
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ pass.active ? t('contentPass.ratings.ADULT.hint') : t('contentPass.status.noneHint') }}</p>
      <p data-testid="content-pass-status-expiry" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ expiryLabel(pass.expiresAt, pass.active, locale, t) }} · {{ methodLabel(pass.method, t) }}
      </p>
    </div>
    <div v-else class="min-w-0 flex-1 space-y-0.5">
      <p class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ t('contentPass.status.none') }}</p>
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('contentPass.status.noneHint') }}</p>
    </div>
  </section>
</template>
