import type { ComposeOption } from 'echarts/core'
import type { PieSeriesOption, BarSeriesOption } from 'echarts/charts'
import type { AriaComponentOption, GridComponentOption, TooltipComponentOption } from 'echarts/components'
import type { ChartDatum, MaterialChartPalette } from '../model/chart'

export type MaterialChartOption = ComposeOption<PieSeriesOption | BarSeriesOption | AriaComponentOption | GridComponentOption | TooltipComponentOption>

/** Only pie/bar components are registered by the renderer. Tooltips use canvas text, never injected HTML. */
export function materialChartOptions(kind: 'distribution' | 'comparison', items: ChartDatum[], palette: MaterialChartPalette, label: string): MaterialChartOption {
  const data = items.map(item => ({ name: item.label, value: Math.max(0, Number.isFinite(item.value) ? item.value : 0), itemStyle: { color: palette[item.color] } }))
  const base: MaterialChartOption = {
    animation: !palette.reducedMotion, animationDuration: 240, animationDurationUpdate: 180,
    textStyle: { fontFamily: palette.font, color: palette.text },
    aria: { enabled: true, label: { description: label } },
    tooltip: { trigger: 'item', renderMode: 'richText', confine: true, backgroundColor: palette.surface,
      borderColor: palette.outline, borderRadius: palette.radius, borderWidth: 1,
      textStyle: { color: palette.text, fontFamily: palette.font }, formatter: kind === 'distribution' ? '{b}: {c} ({d}%)' : '{b}: {c}' }
  }
  if (kind === 'distribution') return { ...base, series: [{ type: 'pie', name: label, radius: ['60%', '82%'], center: ['50%', '50%'],
    data, label: { show: false }, labelLine: { show: false }, stillShowZeroSum: false,
    emptyCircleStyle: { color: palette.track }, itemStyle: { borderColor: palette.surface, borderWidth: 2, borderRadius: 3 },
    emphasis: { scale: true, scaleSize: 5 } }] }
  return { ...base,
    grid: { left: 8, right: 30, top: 16, bottom: 22, containLabel: true },
    xAxis: { type: 'value', minInterval: 1, axisLabel: { color: palette.muted, fontFamily: palette.font }, splitLine: { lineStyle: { color: palette.track } } },
    yAxis: { type: 'category', inverse: true, data: data.map(item => item.name), axisTick: { show: false }, axisLine: { show: false },
      axisLabel: { color: palette.text, fontFamily: palette.font, fontSize: 13 } },
    series: [{ type: 'bar', name: label, data, barMaxWidth: 26, showBackground: true,
      backgroundStyle: { color: palette.track, borderRadius: 4 }, itemStyle: { borderRadius: [0, 4, 4, 0] },
      label: { show: true, position: 'right', color: palette.text, fontFamily: palette.font } }]
  }
}
