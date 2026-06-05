import {
  getGallerySamples,
  getMusicPlaylistSamples,
  getMusicTrackSamples,
  getMusicChartSamples,
  getGameSamples,
  getLiteratureSamples,
  getCommunitySamples,
  getMarketSamples
} from '../../app/mocks/sample-content'

describe('sample-content mock', () => {
  it('returns visual samples (gallery) with required shape', () => {
    const items = getGallerySamples()
    expect(items.length).toBeGreaterThanOrEqual(8)
    for (const it of items) {
      expect(it.id).toBeTypeOf('string')
      expect(it.title).toBeTypeOf('string')
      expect(it.author).toBeTypeOf('string')
      expect(it.ago).toBeTypeOf('string')
      expect(['16:9', '1:1', '4:5']).toContain(it.ratio)
      expect(it.thumbHue).toBeGreaterThanOrEqual(0)
      expect(it.thumbHue).toBeLessThanOrEqual(360)
    }
  })

  it('does not expose video samples after the video page switched to real feed data', async () => {
    const sampleContent = await import('../../app/mocks/sample-content')

    expect('getVideoSamples' in sampleContent).toBe(false)
  })

  it('returns music playlists and tracks', () => {
    const playlists = getMusicPlaylistSamples()
    expect(playlists.length).toBeGreaterThanOrEqual(4)
    for (const p of playlists) {
      expect(p.title).toBeTypeOf('string')
      expect(p.curator).toBeTypeOf('string')
      expect(p.plays).toBeTypeOf('string')
    }
    const tracks = getMusicTrackSamples()
    expect(tracks.length).toBeGreaterThanOrEqual(8)
    for (const t of tracks) {
      expect(t.rank).toBeTypeOf('number')
      expect(t.title).toBeTypeOf('string')
      expect(t.artist).toBeTypeOf('string')
      expect(t.duration).toMatch(/^\d{2}:\d{2}$/)
    }
  })

  it('returns reading samples with tags', () => {
    const items = getLiteratureSamples()
    expect(items.length).toBeGreaterThanOrEqual(6)
    for (const it of items) {
      expect(it.title).toBeTypeOf('string')
      expect(it.summary).toBeTypeOf('string')
      expect(Array.isArray(it.tags)).toBe(true)
      expect(it.tags.length).toBeGreaterThan(0)
    }
  })

  it('returns social samples with interaction counts', () => {
    const items = getCommunitySamples()
    expect(items.length).toBeGreaterThanOrEqual(6)
    for (const it of items) {
      expect(it.user).toBeTypeOf('string')
      expect(it.title).toBeTypeOf('string')
      expect(it.body).toBeTypeOf('string')
      expect(Array.isArray(it.thumbs)).toBe(true)
      expect(it.likes).toBeTypeOf('number')
      expect(it.comments).toBeTypeOf('number')
      expect(it.shares).toBeTypeOf('number')
    }
  })

  it('returns product samples with optional badge', () => {
    const items = getMarketSamples()
    expect(items.length).toBeGreaterThanOrEqual(8)
    const badges = items.map(i => i.badge).filter(Boolean)
    expect(badges.length).toBeGreaterThan(0)
    for (const b of badges) {
      expect(['new', 'sale']).toContain(b)
    }
  })

  it('returns music chart samples with 3 charts each having 3 tracks', () => {
    const charts = getMusicChartSamples()
    expect(charts).toHaveLength(3)
    for (const c of charts) {
      expect(c.name).toBeTypeOf('string')
      expect(c.tracks).toHaveLength(3)
      for (const t of c.tracks) {
        expect(t.title).toBeTypeOf('string')
        expect(t.artist).toBeTypeOf('string')
      }
    }
  })

  it('exposes the remaining channel getters', () => {
    expect(getGallerySamples().length).toBeGreaterThanOrEqual(8)
    expect(getGameSamples().length).toBeGreaterThanOrEqual(8)
  })
})
