import { materialChartOptions } from '../../app/features/analytics/presentation/material-chart-options'
import { chartColorToken, type MaterialChartPalette } from '../../app/features/analytics/model/chart'

const palette: MaterialChartPalette = { primary: '#d0bcff', secondary: '#ccc2dc', tertiary: '#efb8c8', success: '#9bd6a2', warning: '#e9c356', error: '#ffb4ab', outline: '#938f99', text: '#e6e0e9', muted: '#cac4d0', surface: '#2b2930', track: '#211f26', font: 'system-ui', radius: 8, reducedMotion: true }
describe('Material chart configuration', () => {
  it('uses the resolved theme and respects reduced motion without HTML tooltip injection', () => {
    const options = materialChartOptions('distribution', [{ key: 'v', label: '<img onerror="x">', value: 3, color: 'primary' }], palette, 'Published types')
    expect(options.animation).toBe(false)
    expect(options.tooltip).toMatchObject({ renderMode: 'richText', backgroundColor: palette.surface, textStyle: { color: palette.text, fontFamily: palette.font } })
    expect(options.series).toMatchObject([{ stillShowZeroSum: false, data: [{ value: 3, itemStyle: { color: palette.primary } }] }])
    expect(chartColorToken('success')).toBe('var(--md-custom-color-success)')
  })
  it('keeps zero/invalid metrics empty and keeps valid ratios accurate', () => {
    const options = materialChartOptions('comparison', [{ key: 'v', label: 'V', value: Number.NaN, color: 'primary' }, { key: 'm', label: 'M', value: 5, color: 'success' }], palette, 'Interactions')
    expect(options.series).toMatchObject([{ data: [{ value: 0 }, { value: 5 }] }])
  })
})
