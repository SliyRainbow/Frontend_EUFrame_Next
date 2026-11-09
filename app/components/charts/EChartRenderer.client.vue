<script setup lang="ts">
import { use } from 'echarts/core'
import { PieChart, BarChart } from 'echarts/charts'
import { AriaComponent, GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import VChart from 'vue-echarts'
import { ref, watch } from 'vue'
import type { MaterialChartOption } from '../../features/analytics/presentation/material-chart-options'

use([PieChart, BarChart, GridComponent, TooltipComponent, AriaComponent, CanvasRenderer])
const props = defineProps<{ option: MaterialChartOption, activeIndex: number }>()
const emit = defineEmits<{ ready: [], activate: [index: number | null] }>()
const chart = ref<InstanceType<typeof VChart> | null>(null)
watch(() => props.activeIndex, index => {
  chart.value?.dispatchAction({ type: 'downplay', seriesIndex: 0 })
  if (index >= 0) chart.value?.dispatchAction({ type: 'highlight', seriesIndex: 0, dataIndex: index })
})
function activate(event: { dataIndex?: number }) { emit('activate', event.dataIndex ?? null) }
</script>

<template>
  <VChart ref="chart" class="h-full w-full" :option="option" :init-options="{ renderer: 'canvas' }" autoresize @finished="emit('ready')" @mouseover="activate" @click="activate" @globalout="emit('activate', null)" />
</template>
