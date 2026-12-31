/**
 * 音乐播放器测试用的假播放器与假全站运行时：状态都是 ref（测试里直接改），动作都是 vi.fn。
 * 播放器里的 tracks 就是它当前的播放队列，换掉它就相当于全站播放器改放别的作品。
 */
import { computed, ref, type Ref } from 'vue'
import { vi } from 'vitest'
import type { AudioPlayerController } from '../../app/composables/music/useAudioPlayer'
import type { MusicPlayableItem } from '../../app/features/content/model/musicDetail'
import type { MusicPlayerQueueMeta, MusicPlayerRuntime } from '../../app/runtime/musicPlayer.client'

export function musicTrack(id: string, title = `曲目 ${id}`, duration = ''): MusicPlayableItem {
  return { id, title, sourceUrl: `https://cdn.example.test/${id}.mp3`, duration, fileName: '', mimeType: 'audio/mpeg' }
}

export type FakeAudioPlayer = AudioPlayerController & { tracks: Ref<MusicPlayableItem[]> }

export function fakeAudioPlayer(queue: MusicPlayableItem[] = []): FakeAudioPlayer {
  const tracks = ref(queue)
  const activeIndex = ref(0)
  const activeTrack = computed(() => tracks.value[activeIndex.value] ?? null)
  return {
    tracks,
    activeIndex,
    activeId: computed(() => activeTrack.value?.id ?? ''),
    activeTrack,
    playing: ref(false),
    currentTime: ref(0),
    duration: ref(0),
    volume: ref(1),
    muted: ref(false),
    repeat: ref<'off' | 'all' | 'one'>('off'),
    shuffle: ref(false),
    error: ref(''),
    loading: ref(false),
    toggle: vi.fn(async () => {}),
    playIndex: vi.fn(async () => {}),
    selectTrack: vi.fn(),
    seek: vi.fn(),
    setVolume: vi.fn(),
    toggleMute: vi.fn(),
    cycleRepeat: vi.fn(),
    toggleShuffle: vi.fn(),
    previous: vi.fn(),
    next: vi.fn(),
    pause: vi.fn()
  }
}

export type FakeMusicRuntime = MusicPlayerRuntime & { player: FakeAudioPlayer }

export function fakeMusicRuntime(queue: MusicPlayableItem[] = [musicTrack('a', '当前曲目'), musicTrack('b')], meta: Partial<MusicPlayerQueueMeta> = {}): FakeMusicRuntime {
  const player = fakeAudioPlayer(queue)
  const queueMeta = ref<MusicPlayerQueueMeta | null>({
    articleId: '9',
    title: '测试作品',
    artist: '',
    album: '',
    coverUrl: '',
    authorId: '42',
    authorName: '叨叨jess',
    authorAvatarUrl: '/api/uploads/avatar.png',
    lyricsByTrackId: {},
    ...meta
  })
  return {
    player,
    queue: player.tracks,
    meta: queueMeta,
    immersiveOpen: ref(false),
    activeLyrics: computed(() => queueMeta.value?.lyricsByTrackId[player.activeId.value] ?? null),
    hydratePrefs: vi.fn(),
    ensureQueue: vi.fn(),
    play: vi.fn(async () => {}),
    stop: vi.fn()
  }
}

/**
 * Material Web 控件在测试里没有注册：Vue 把 disabled 等写成普通属性，false 会写成 "false"。
 * 这里按「属性存在且不是 false」判断是否禁用。
 */
export function isDisabled(element: { attributes: (name: string) => string | undefined }): boolean {
  const value = element.attributes('disabled')
  return value !== undefined && value !== 'false'
}

/** Material Web 控件在测试里没有注册：值、选中状态直接写在元素上，再派发事件 */
export async function setControl(element: { element: Element, trigger: (event: string) => Promise<void> }, event: 'input' | 'change', patch: Record<string, unknown>) {
  Object.assign(element.element, patch)
  await element.trigger(event)
}
