export type ChartColorRole = 'primary' | 'secondary' | 'tertiary' | 'success' | 'warning' | 'error' | 'outline'
export interface ChartDatum { key: string, label: string, value: number, color: ChartColorRole }
export function chartColorToken(role: ChartColorRole): string {
  return `var(--${role === 'success' || role === 'warning' ? 'md-custom' : 'md-sys'}-color-${role})`
}
export interface MaterialChartPalette {
  primary: string
  secondary: string
  tertiary: string
  success: string
  warning: string
  error: string
  outline: string
  text: string
  muted: string
  surface: string
  track: string
  font: string
  radius: number
  reducedMotion: boolean
}
