import { defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { useMusicLyrics } from '../../app/composables/content/useMusicLyrics'
import type { MusicLyricsSource } from '../../app/types/music'

const api = vi.hoisted(() => ({ fetchMusicLyrics: vi.fn() }))
vi.mock('../../app/features/content/api/media-files', async original => ({
  ...await original<typeof import('../../app/features/content/api/media-files')>(), ...api
}))
const session = { sessionKey: ref('A:1') }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))

describe('lyrics session and track ownership', () => {
  beforeEach(() => { api.fetchMusicLyrics.mockReset(); session.sessionKey.value = 'A:1' })

  it('clears on every session change, including same-account re-login, and ignores late content', async () => {
    let finishOld!: (value: string) => void
    api.fetchMusicLyrics.mockReturnValueOnce(new Promise(resolve => { finishOld = resolve }))
      .mockResolvedValueOnce('B lyrics').mockResolvedValueOnce('A new login')
    let lyrics!: ReturnType<typeof useMusicLyrics>
    const wrapper = mount(defineComponent({ setup() { lyrics = useMusicLyrics('track', { format: 'lrc', url: '/private' }); return () => null } }))
    const signal = api.fetchMusicLyrics.mock.calls[0]![1].signal as AbortSignal
    session.sessionKey.value = 'B:2'
    expect(lyrics.content.value).toBe('')
    expect(signal.aborted).toBe(true)
    await flushPromises()
    finishOld('A stale')
    await flushPromises()
    expect(lyrics.content.value).toBe('B lyrics')
    session.sessionKey.value = 'A:3'
    await flushPromises()
    expect(lyrics.content.value).toBe('A new login')
    wrapper.unmount()
  })

  it('stops loading when changing to inline lyrics, and aborts on unmount', async () => {
    let finish!: (text: string) => void
    api.fetchMusicLyrics.mockReturnValue(new Promise(resolve => { finish = resolve }))
    const source = ref<MusicLyricsSource>({ format: 'lrc', url: '/remote' })
    let lyrics!: ReturnType<typeof useMusicLyrics>
    const wrapper = mount(defineComponent({ setup() { lyrics = useMusicLyrics('track', source); return () => null } }))
    source.value = { format: 'plain', content: 'inline' }
    expect(lyrics.loading.value).toBe(false)
    finish('obsolete')
    await flushPromises()
    expect(lyrics.content.value).toBe('')
    source.value = { format: 'lrc', url: '/other' }
    const signal = api.fetchMusicLyrics.mock.lastCall![1].signal as AbortSignal
    wrapper.unmount()
    expect(signal.aborted).toBe(true)
  })
})
