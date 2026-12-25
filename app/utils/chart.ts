import type { MaterialChartPalette } from '../types/chartPalette'

export type { MaterialChartPalette }
export type ChartColorRole = 'primary' | 'secondary' | 'tertiary' | 'success' | 'warning' | 'error' | 'outline'
export interface ChartDatum { key: string, label: string, value: number, color: ChartColorRole }
export function chartColorToken(role: ChartColorRole): string {
  return `var(--${role === 'success' || role === 'warning' ? 'md-custom' : 'md-sys'}-color-${role})`
}
