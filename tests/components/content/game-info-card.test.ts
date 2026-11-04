import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import GameInfoCard from '../../../app/components/content/detail/GameInfoCard.vue'
import { createEmptyGameDetail, type GamePackageView, type GameReleaseView } from '../../../app/features/content/model/game-detail'

const global = { stubs: { UIcon: { props: ['name'], template: '<span :data-icon="name" />' } } }

function pack(overrides: Partial<GamePackageView> = {}): GamePackageView {
  return {
    id: 'p1', assetId: 'a1', label: '', platform: 'WINDOWS', architecture: 'X64', url: '/api/content/media-assets/a1/content',
    mimeType: 'application/zip', byteSize: 3 * 1024 * 1024, fileName: 'Game-Win64.zip', ...overrides
  }
}

function release(overrides: Partial<GameReleaseView> = {}): GameReleaseView {
  return { id: 'r1', versionName: '', releaseDate: '', notes: '', packages: [pack()], links: [], ...overrides }
}

describe('GameInfoCard', () => {
  it('lists the facts that exist, with platforms gathered from every release', () => {
    const detail = {
      ...createEmptyGameDetail('1'), developer: 'Studio', releaseDate: '2026/08/01',
      releases: [
        release({ packages: [pack(), pack({ id: 'p2', platform: 'OTHER' })], links: [{ id: 'l1', label: '网盘', platform: 'ANDROID', host: 'pan.baidu.com' }] }),
        release({ id: 'r2', versionName: '1.1', packages: [pack({ id: 'p3', platform: 'WINDOWS' })] })
      ]
    }

    const wrapper = mount(GameInfoCard, { props: { detail }, global })

    expect(wrapper.find('[data-testid="game-info-engine"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="game-info-developer"]').text()).toContain('Studio')
    expect(wrapper.get('[data-testid="game-info-releaseDate"]').text()).toContain('2026/08/01')
    expect(wrapper.get('[data-testid="game-info-platforms"]').text()).toContain('Windows / Android')
    // 与介绍区、视频/音乐详情页同一种白色区块（surface 底色和页面底色一样，看不出是卡片）
    expect(wrapper.get('[data-testid="game-info-card"]').classes()).toEqual(expect.arrayContaining(['border', 'border-slate-100', 'bg-white', 'p-5', 'dark:bg-slate-900']))
  })

  it('renders nothing when there is nothing to tell', () => {
    const wrapper = mount(GameInfoCard, { props: { detail: createEmptyGameDetail('1') }, global })

    expect(wrapper.find('[data-testid="game-info-card"]').exists()).toBe(false)
  })
})
