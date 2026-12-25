import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import MusicTrackEditor from '../../../app/components/content/editor/MusicTrackEditor.vue'
import { createMusicTrack, type MusicTrackDraft } from '../../../app/features/content/model/draft'

const MediaAssetFieldStub = {
  name: 'MediaAssetField',
  props: ['modelValue', 'label', 'kind', 'required', 'testId'],
  emits: ['update:modelValue', 'asset-picked'],
  template: '<div :data-testid="testId" :data-kind="kind">{{ modelValue }}</div>'
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    MediaAssetField: MediaAssetFieldStub
  }
}

function mountEditor(tracks: MusicTrackDraft[]) {
  return mount(MusicTrackEditor, {
    props: { albumTitle: 'Destabilize', albumArtist: 'PrinceWhateverer', releaseDate: '2026-07-19', tracks },
    global
  })
}

function lastTracks(wrapper: ReturnType<typeof mountEditor>): MusicTrackDraft[] {
  return wrapper.emitted('update:tracks')!.at(-1)![0] as MusicTrackDraft[]
}

describe('MusicTrackEditor', () => {
  it('uploads .lrc / .txt lyrics directly, infers format, configures LRC offsetMs, and cleans up on removal', async () => {
    let tracks = [{ ...createMusicTrack(0), title: 'Code Phantom', audioAssetId: '501' }]
    const wrapper = mountEditor(tracks)

    const lyricsField = wrapper.findAllComponents(MediaAssetFieldStub).find(item => item.props('testId') === 'music-lyrics-asset-0')!
    expect(lyricsField.props('kind')).toBe('lyrics')

    lyricsField.vm.$emit('asset-picked', { id: '601', originalFilename: 'code-phantom.lrc' })
    tracks = lastTracks(wrapper)
    expect(tracks[0]!.lyrics).toEqual([
      expect.objectContaining({ sourceAssetId: '601', format: 'LRC', contentText: '', offsetMs: 0, defaultLyrics: true })
    ])
    await wrapper.setProps({ tracks })

    const offsetInput = wrapper.get('[data-testid="music-lyrics-offset-0"]')
    ;(offsetInput.element as HTMLInputElement).value = '-250'
    await offsetInput.trigger('input')
    tracks = lastTracks(wrapper)
    expect(tracks[0]!.lyrics[0]!.offsetMs).toBe(-250)
    await wrapper.setProps({ tracks })
    expect(wrapper.get('[data-testid="music-lyrics-badge-0"]').text()).toBe('LRC · -250ms')

    // 切换为 .txt 纯文本文件时自动切换 PLAIN 并归零偏移
    lyricsField.vm.$emit('asset-picked', { id: '602', originalFilename: 'plain-lyrics.txt' })
    tracks = lastTracks(wrapper)
    expect(tracks[0]!.lyrics[0]).toMatchObject({ sourceAssetId: '602', format: 'PLAIN', offsetMs: 0 })
    await wrapper.setProps({ tracks })

    // 清空直传文件后移除空歌词记录，避免提交空条目报错
    lyricsField.vm.$emit('update:modelValue', '')
    tracks = lastTracks(wrapper)
    expect(tracks[0]!.lyrics).toEqual([])
  })

  it('preserves migrated inline text lyrics until explicitly cleared or replaced by a file', async () => {
    let tracks: MusicTrackDraft[] = [{
      ...createMusicTrack(0),
      title: 'Legacy Track',
      audioAssetId: '501',
      lyrics: [{
        lyricsId: '12',
        languageTag: 'zh-CN',
        format: 'LRC',
        contentText: '[00:01.00]老站内嵌歌词',
        sourceAssetId: '',
        offsetMs: 0,
        defaultLyrics: true
      }]
    }]
    const wrapper = mountEditor(tracks)
    expect(wrapper.find('[data-testid="music-lyrics-legacy-0"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="music-lyrics-badge-0"]').text()).toBe('内嵌歌词')

    await wrapper.get('[data-testid="music-lyrics-clear-legacy-0"]').trigger('click')
    tracks = lastTracks(wrapper)
    expect(tracks[0]!.lyrics).toEqual([])
  })

  it('removes only the selected language from a multi-language track', async () => {
    let tracks: MusicTrackDraft[] = [{
      ...createMusicTrack(0),
      title: 'Two languages',
      audioAssetId: '501',
      lyrics: [
        { lyricsId: 'zh', languageTag: 'zh-CN', format: 'LRC', contentText: '', sourceAssetId: '601', offsetMs: 0, defaultLyrics: true },
        { lyricsId: 'en', languageTag: 'en', format: 'PLAIN', contentText: 'English', sourceAssetId: '602', offsetMs: 0, defaultLyrics: false }
      ]
    }]
    const wrapper = mountEditor(tracks)
    const field = wrapper.findAllComponents(MediaAssetFieldStub).find(item => item.props('testId') === 'music-lyrics-asset-0')!
    field.vm.$emit('update:modelValue', '')
    tracks = lastTracks(wrapper)
    expect(tracks[0]!.lyrics).toEqual([expect.objectContaining({ lyricsId: 'en', defaultLyrics: true })])
  })
})
