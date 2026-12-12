import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import VideoEpisodeEditor from '../../../app/components/content/editor/VideoEpisodeEditor.vue'
import {
  createContentDraft,
  createVideoEpisode,
  validateContentDraft,
  type ContentDraftValidationIssue,
  type VideoEpisodeDraft
} from '../../../app/features/content/model/draft'

const MediaAssetFieldStub = {
  name: 'MediaAssetField',
  props: ['modelValue', 'label', 'kind', 'required', 'showDownloadPolicy', 'downloadPolicy', 'testId'],
  emits: ['update:modelValue', 'asset-picked', 'update:downloadPolicy'],
  template: '<div :data-testid="testId" :data-kind="kind" :data-policy="downloadPolicy">{{ modelValue }}</div>'
}

const UMdSelectStub = {
  name: 'UMdSelect',
  props: ['modelValue', 'options', 'label', 'disabled', 'testId'],
  emits: ['update:modelValue'],
  template: '<div :data-testid="testId" :data-value="modelValue" :data-disabled="String(Boolean(disabled))" />'
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    MediaAssetField: MediaAssetFieldStub,
    UMdSelect: UMdSelectStub
  }
}

function mountEditor(episodes: VideoEpisodeDraft[], issues: ContentDraftValidationIssue[] = []) {
  return mount(VideoEpisodeEditor, { props: { episodes, issues }, global })
}

function lastEpisodes(wrapper: ReturnType<typeof mountEditor>): VideoEpisodeDraft[] {
  return wrapper.emitted('update:episodes')!.at(-1)![0] as VideoEpisodeDraft[]
}

describe('VideoEpisodeEditor', () => {
  it('adds multi-language subtitle tracks, infers Artplayer format and language from filenames, and keeps a single default', async () => {
    let episodes = [{ ...createVideoEpisode(), title: '第一集', videoAssetId: '100' }]
    const wrapper = mountEditor(episodes)

    await wrapper.get('[data-testid="add-video-subtitle-0"]').trigger('click')
    episodes = lastEpisodes(wrapper)
    expect(episodes[0]!.subtitles).toEqual([
      expect.objectContaining({ assetId: '', languageTag: 'zh-CN', label: '简体中文', format: 'SRT', defaultSubtitle: true })
    ])
    await wrapper.setProps({ episodes })

    // 上传英文 WebVTT 字幕时自动识别 VTT 格式与 English 语种标签
    const firstSubtitleField = wrapper.findAllComponents(MediaAssetFieldStub).find(item => item.props('testId') === 'video-subtitle-asset-0-0')!
    expect(firstSubtitleField.props('kind')).toBe('subtitle')
    firstSubtitleField.vm.$emit('asset-picked', { id: '201', originalFilename: 'episode-01.en.vtt' })
    episodes = lastEpisodes(wrapper)
    expect(episodes[0]!.subtitles[0]).toMatchObject({
      assetId: '201',
      format: 'VTT',
      languageTag: 'en',
      label: 'English',
      defaultSubtitle: true
    })
    await wrapper.setProps({ episodes })

    // 再添加第二条字幕，自动分配尚未占用的 zh-CN，且默认开启仍保持单选在第一条
    await wrapper.get('[data-testid="add-video-subtitle-0"]').trigger('click')
    episodes = lastEpisodes(wrapper)
    expect(episodes[0]!.subtitles).toHaveLength(2)
    expect(episodes[0]!.subtitles[1]).toMatchObject({
      languageTag: 'zh-CN',
      label: '简体中文',
      defaultSubtitle: false
    })
    await wrapper.setProps({ episodes })

    // 选择双语 ASS 字幕并切换为默认开启，第一条自动取消默认
    const secondSubtitleField = wrapper.findAllComponents(MediaAssetFieldStub).find(item => item.props('testId') === 'video-subtitle-asset-0-1')!
    secondSubtitleField.vm.$emit('asset-picked', { id: '202', originalFilename: 'ep01.中英双语.ass' })
    episodes = lastEpisodes(wrapper)
    expect(episodes[0]!.subtitles[1]).toMatchObject({
      assetId: '202',
      format: 'ASS',
      languageTag: 'zh-CN',
      label: '中英双语'
    })
    await wrapper.setProps({ episodes })

    await wrapper.get('[data-testid="video-subtitle-default-0-1"]').trigger('click')
    episodes = lastEpisodes(wrapper)
    expect(episodes[0]!.subtitles.map(item => item.defaultSubtitle)).toEqual([false, true])
  })

  it('rejects duplicate language + asset pairs in draft validation', () => {
    const draft = createContentDraft('VIDEO')
    draft.title = '多语字幕测试视频'
    draft.video.episodes = [{
      title: 'EP1',
      videoAssetId: '10',
      posterAssetId: '',
      subtitles: [
        { assetId: '88', languageTag: 'zh-CN', label: '简体中文', format: 'ASS', defaultSubtitle: true },
        { assetId: '88', languageTag: 'zh-CN', label: '重复简体', format: 'ASS', defaultSubtitle: false }
      ]
    }]

    const validation = validateContentDraft(draft, 'submit')
    expect(validation.valid).toBe(false)
    expect(validation.issues).toContainEqual({ path: 'video.episodes.0.subtitles.1.assetId', code: 'duplicate' })
  })

  it('exposes inline download policy controls for episode video and subtitle files', () => {
    const episodes: VideoEpisodeDraft[] = [{
      title: 'EP1',
      videoAssetId: '100',
      posterAssetId: '',
      subtitles: [{ assetId: '201', languageTag: 'en', label: 'English', format: 'VTT', defaultSubtitle: true }]
    }]
    const wrapper = mount(VideoEpisodeEditor, {
      props: {
        episodes,
        downloadSettings: { resources: [{ assetId: '100', policy: 'PASS' }, { assetId: '201', policy: 'REPLY' }], ebookPolicy: 'ALLOW' }
      },
      global
    })

    expect(wrapper.get('[data-testid="video-asset-0"]').attributes('data-policy')).toBe('PASS')
    expect(wrapper.get('[data-testid="video-subtitle-policy-0-0"]').attributes('data-value')).toBe('REPLY')

    const subPolicy = wrapper.findAllComponents(UMdSelectStub).find(item => item.props('testId') === 'video-subtitle-policy-0-0')!
    subPolicy.vm.$emit('update:modelValue', 'SIGNIN')
    expect(wrapper.emitted('update:downloadPolicy')).toEqual([['201', 'SIGNIN']])
  })
})
