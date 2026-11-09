<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import MaterialChart from '../charts/MaterialChart.vue'
import { chartColorToken, type ChartDatum } from '../../features/analytics/model/chart'

const props = defineProps<{
  title: string
  totalLabel: string
  items: ChartDatum[]
}>()
const { locale } = useI18n()
const activeKey = ref<string | null>(null)
const total = computed(() => props.items.reduce((sum, item) => sum + Math.max(0, item.value), 0))
const selected = computed(() => props.items.find(item => item.key === activeKey.value))
const number = computed(() => new Intl.NumberFormat(locale.value))
const percent = computed(() => new Intl.NumberFormat(locale.value, { style: 'percent', maximumFractionDigits: 1 }))
const percentage = (value: number) => percent.value.format(total.value ? value / total.value : 0)
</script>

<template>
  <section class="min-w-0 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4">
    <h2 class="text-sm font-semibold">{{ title }}</h2>
    <div class="mt-3 flex flex-wrap items-center justify-center gap-4">
      <div class="relative size-40 shrink-0">
        <MaterialChart kind="distribution" :items="items" :label="title" :active-key="activeKey" @activate="activeKey = $event" />
        <div class="pointer-events-none absolute inset-0 grid content-center justify-items-center gap-1">
          <span class="text-2xl font-bold tabular-nums">{{ number.format(selected?.value ?? total) }}</span>
          <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ selected?.label ?? totalLabel }}</span>
        </div>
      </div>
      <ul class="min-w-40 flex-1 space-y-1">
        <li v-for="item in items" :key="item.key">
          <button type="button" class="flex min-h-10 w-full items-center gap-2 rounded-full px-3 text-left text-sm hover:bg-[var(--md-sys-color-surface-container)] focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]" :class="{ 'bg-[var(--md-sys-color-secondary-container)]': activeKey === item.key }" :aria-pressed="activeKey === item.key" @click="activeKey = item.key" @focus="activeKey = item.key" @blur="activeKey = null" @mouseenter="activeKey = item.key" @mouseleave="activeKey = null">
            <span class="size-2.5 shrink-0 rounded-full" :style="{ backgroundColor: chartColorToken(item.color) }" />
            <span class="min-w-0 flex-1">{{ item.label }}</span>
            <span class="font-semibold tabular-nums">{{ number.format(item.value) }}</span>
            <span class="w-12 text-right text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ percentage(item.value) }}</span>
          </button>
        </li>
      </ul>
    </div>
  </section>
</template>
