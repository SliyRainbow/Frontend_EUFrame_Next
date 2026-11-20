import { describe, expect, it } from 'vitest'
import { hasGameInfo, summarizeGameInfo } from '../../app/features/content/presentation/content-game-info'
import type { GameReleaseView } from '../../app/features/content/model/game-detail'

function release(overrides: Partial<GameReleaseView> = {}): GameReleaseView {
  return { id: 'r1', versionName: '', releaseDate: '', notes: '', packages: [], links: [], ...overrides }
}
const pack = (platform: string) => ({ id: platform, assetId: platform, label: '', platform, architecture: 'ANY', url: '/file.zip', mimeType: 'application/zip', byteSize: 0, fileName: 'file.zip' })
const link = (platform: string) => ({ id: platform, label: '网盘', platform, host: 'pan.baidu.com' })

describe('game information shown on the cover', () => {
  it('lists the platforms of files and links once each in a fixed order, without the unknown platform', () => {
    const info = summarizeGameInfo({
      developer: '', engine: '', releaseDate: '',
      releases: [
        release({ packages: [pack('ANDROID'), pack('OTHER')], links: [link('WINDOWS')] }),
        release({ id: 'r2', packages: [pack('WINDOWS')], links: [link('WEB')] })
      ]
    })
    expect(info.platforms).toEqual(['WINDOWS', 'ANDROID', 'WEB'])
  })

  it('keeps the author\'s version order, drops unnamed versions and trims the written fields', () => {
    const info = summarizeGameInfo({
      developer: ' Studio ', engine: ' Godot ', releaseDate: '2026/11/01',
      releases: [release({ versionName: '1.4' }), release({ id: 'r2', versionName: ' ' }), release({ id: 'r3', versionName: '1.3' }), release({ id: 'r4', versionName: '1.4' })]
    })
    expect(info).toEqual({ platforms: [], versions: ['1.4', '1.3'], developer: 'Studio', engine: 'Godot', releaseDate: '2026/11/01' })
    expect(hasGameInfo(info)).toBe(true)
  })

  it('has nothing to show when the work carries no game information of its own', () => {
    const info = summarizeGameInfo({ developer: '', engine: '', releaseDate: '', releases: [release({ packages: [pack('OTHER')] })] })
    expect(hasGameInfo(info)).toBe(false)
  })
})
