import { mount } from '@vue/test-utils'
import ChartCard from '../../../app/components/content/cards/ChartCard.vue'
import type { MusicChartData } from '../../../app/mocks/sample-content'

const sample: MusicChartData = {
  id: 'chart-hot',
  name: '热歌榜',
  coverHue: 0,
  tracks: [
    { title: '夏日的风', artist: '林夕' },
    { title: '城市的夜晚', artist: '陈奕迅' },
    { title: '星河漫游', artist: '周杰伦' }
  ]
}

describe('ChartCard', () => {
  it('renders chart name', () => {
    const wrapper = mount(ChartCard, { props: { data: sample } })
    expect(wrapper.get('[data-testid="chart-card-name"]').text()).toBe('热歌榜')
  })

  it('renders 3 track rows with rank, title, and artist', () => {
    const wrapper = mount(ChartCard, { props: { data: sample } })
    const rows = wrapper.findAll('[data-testid="chart-card-track"]')
    expect(rows).toHaveLength(3)
    expect(rows[0]!.text()).toContain('夏日的风')
    expect(rows[0]!.text()).toContain('林夕')
    expect(rows[2]!.text()).toContain('周杰伦')
  })

  it('applies gradient cover based on coverHue', () => {
    const wrapper = mount(ChartCard, { props: { data: sample } })
    const cover = wrapper.get('[data-testid="chart-card-cover"]')
    expect(cover.attributes('style')).toContain('hsl(0')
  })
})
