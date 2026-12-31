import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createMusicPlayerRuntime } from '../../app/runtime/musicPlayer.client'
import { createEmptyMusicDetail, type MusicDetailDTO } from '../../app/features/content/model/musicDetail'
import type { AudioAdapter } from '../../app/composables/music/useAudioPlayer'

class FakeAudioAdapter implements AudioAdapter {
  src = ''
  currentTime = 0
  duration = 100
  volume = 1
  muted = false
  loop = false
  paused = true
  play = vi.fn(async () => { this.paused = false; this.emit('play') })
  pause = vi.fn(() => { this.paused = true; this.emit('pause') })
  load = vi.fn()
  private listeners = new Map<string, Set<() => void>>()
  addEventListener(name: string, listener: () => void) {
    const set = this.listeners.get(name) ?? new Set()
    set.add(listener)
    this.listeners.set(name, set)
  }

  removeEventListener(name: string, listener: () => void) {
    this.listeners.get(name)?.delete(listener)
  }

  emit(name: string) {
    for (const listener of this.listeners.get(name) ?? []) listener()
  }
}

function makeDetail(id: string, trackIds: string[] = ['a', 'b']): MusicDetailDTO {
  const detail = createEmptyMusicDetail(id)
  detail.title = `作品 ${id}`
  detail.artist = '测试艺术家'
  detail.album = '测试专辑'
  detail.audioSources = trackIds.map(trackId => ({
    id: trackId,
    title: `曲目 ${trackId}`,
    sourceUrl: `https://cdn.example.test/${trackId}.mp3`,
    duration: '200',
    fileName: `${trackId}.mp3`,
    mimeType: 'audio/mpeg'
  }))
  detail.lyricsByTrackId = { a: { format: 'plain', content: '啦啦啦' } }
  return detail
}

function makeRuntime() {
  const adapter = new FakeAudioAdapter()
  const runtime = createMusicPlayerRuntime(() => adapter)
  return { runtime, adapter }
}

describe('music player runtime', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('play loads the queue and starts playback from the first track', async () => {
    const { runtime, adapter } = makeRuntime()
    await runtime.play(makeDetail('9'))
    expect(runtime.meta.value?.articleId).toBe('9')
    expect(runtime.queue.value).toHaveLength(2)
    expect(adapter.src).toContain('/a.mp3')
    expect(runtime.player.playing.value).toBe(true)
  })

  it('play accepts a track id to start from a specific track', async () => {
    const { runtime, adapter } = makeRuntime()
    await runtime.play(makeDetail('9'), 'b')
    expect(adapter.src).toContain('/b.mp3')
    expect(runtime.player.activeId.value).toBe('b')
  })

  it('ensureQueue preloads without interrupting playback of the same article', async () => {
    const { runtime } = makeRuntime()
    const detail = makeDetail('9')
    await runtime.play(detail, 'b')
    runtime.ensureQueue(detail)
    expect(runtime.player.playing.value).toBe(true)
    expect(runtime.player.activeId.value).toBe('b')
  })

  it('ensureQueue with a different article pauses and resets the queue', async () => {
    const { runtime } = makeRuntime()
    await runtime.play(makeDetail('9'), 'b')
    runtime.ensureQueue(makeDetail('10', ['x']))
    expect(runtime.player.playing.value).toBe(false)
    expect(runtime.meta.value?.articleId).toBe('10')
    expect(runtime.queue.value.map(track => track.id)).toEqual(['x'])
    expect(runtime.player.activeIndex.value).toBe(0)
  })

  it('stop clears queue and meta so the mini bar hides', async () => {
    const { runtime } = makeRuntime()
    runtime.immersiveOpen.value = true
    await runtime.play(makeDetail('9'))
    runtime.stop()
    expect(runtime.queue.value).toHaveLength(0)
    expect(runtime.meta.value).toBeNull()
    expect(runtime.immersiveOpen.value).toBe(false)
  })

  it('activeLyrics resolves the current track lyrics from queue metadata', async () => {
    const { runtime } = makeRuntime()
    await runtime.play(makeDetail('9'), 'a')
    expect(runtime.activeLyrics.value?.format).toBe('plain')
    await runtime.play(makeDetail('9'), 'b')
    expect(runtime.activeLyrics.value).toBeNull()
  })

  it('persists volume preference and restores it in a fresh runtime', async () => {
    const first = makeRuntime()
    await first.runtime.play(makeDetail('9'))
    first.runtime.player.setVolume(0.35)
    await nextTick()
    expect(localStorage.getItem('euframe-music-prefs')).toContain('0.35')

    const second = makeRuntime()
    expect(second.runtime.player.volume.value).toBe(0.35)
  })

  it('defers localStorage preference restoration until hydratePrefs runs to preserve SSR hydration parity', () => {
    localStorage.setItem('euframe-music-prefs', JSON.stringify({ volume: 0.64, muted: true, repeat: 'one' }))
    const adapter = new FakeAudioAdapter()
    const runtime = createMusicPlayerRuntime(() => adapter, { deferPrefs: true })

    expect(runtime.player.volume.value).toBe(1)
    expect(runtime.player.muted.value).toBe(false)
    expect(runtime.player.repeat.value).toBe('off')

    runtime.hydratePrefs()
    expect(runtime.player.volume.value).toBe(0.64)
    expect(runtime.player.muted.value).toBe(true)
    expect(runtime.player.repeat.value).toBe('one')
    expect(runtime.player.shuffle.value).toBe(false)
  })

  it('persists shuffle preference in euframe-music-prefs and restores it in a fresh runtime', async () => {
    const first = makeRuntime()
    await first.runtime.play(makeDetail('9'))
    first.runtime.player.toggleShuffle()
    await nextTick()
    expect(JSON.parse(localStorage.getItem('euframe-music-prefs') ?? '{}')).toMatchObject({ shuffle: true })

    const second = makeRuntime()
    expect(second.runtime.player.shuffle.value).toBe(true)
  })
})
