<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import type { ChartDatum } from '../../features/analytics/model/chart'
import { materialChartOptions } from '../../features/analytics/presentation/material-chart-options'
import { useMaterialChartPalette } from '../../composables/ui/useMaterialChartPalette'

const props = defineProps<{ kind: 'distribution' | 'comparison', items: ChartDatum[], label: string, activeKey?: string | null }>()
const emit = defineEmits<{ activate: [key: string | null] }>()
const EChartRenderer = defineAsyncComponent(() => import('./EChartRenderer.client.vue'))
const palette = useMaterialChartPalette()
const ready = ref(false)
const option = computed(() => palette.value ? materialChartOptions(props.kind, props.items, palette.value, props.label) : null)
const activeIndex = computed(() => props.items.findIndex(item => item.key === props.activeKey))
watch(option, () => { ready.value = false }, { flush: 'sync' })
</script>

<template>
  <div data-testid="material-chart" :data-ready="ready" :aria-busy="!ready" class="h-full min-h-0 w-full" :aria-label="label" role="img">
    <EChartRenderer v-if="option" :option="option" :active-index="activeIndex" @ready="ready = true" @activate="emit('activate', $event == null ? null : items[$event]?.key ?? null)" />
    <div v-else class="h-full w-full rounded-xl bg-[var(--md-sys-color-surface-container)]" aria-hidden="true" />
  </div>
</template>
