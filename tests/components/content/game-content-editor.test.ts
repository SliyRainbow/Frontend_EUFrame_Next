import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import GameContentEditor from '../../../app/components/content/editor/GameContentEditor.vue'
import GameReleaseCard from '../../../app/components/content/editor/GameReleaseCard.vue'
import {
  createGameDownloadLink,
  createGamePackage,
  createGameRelease,
  type ContentDraftValidationIssue,
  type GameReleaseDraft
} from '../../../app/features/content/model/draft'
import { GAME_LIMITS } from '../../../app/features/content/model/game'

const MediaAssetFieldStub = {
  name: 'MediaAssetField',
  props: ['modelValue', 'label', 'kind', 'required', 'testId'],
  emits: ['update:modelValue', 'asset-picked'],
  template: '<div :data-testid="testId" :data-kind="kind">{{ modelValue }}</div>'
}

const UMdSelectStub = {
  name: 'UMdSelect',
  props: ['modelValue', 'options', 'label', 'testId'],
  emits: ['update:modelValue'],
  template: '<div :data-testid="testId" :data-value="modelValue" />'
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    MediaAssetField: MediaAssetFieldStub,
    UMdSelect: UMdSelectStub
  }
}

function mountCard(release: GameReleaseDraft, issues: ContentDraftValidationIssue[] = []) {
  return mount(GameReleaseCard, { props: { release, index: 0, count: 2, issues }, global })
}

function lastRelease(wrapper: ReturnType<typeof mountCard>): GameReleaseDraft {
  return wrapper.emitted('update:release')!.at(-1)![0] as GameReleaseDraft
}

describe('GameReleaseCard', () => {
  it('adds a file row that uploads archives, and a link row', async () => {
    const release = createGameRelease()
    const wrapper = mountCard(release)

    await wrapper.get('[data-testid="game-add-package-0"]').trigger('click')
    expect(lastRelease(wrapper).packages).toEqual([expect.objectContaining({ assetId: '', platform: 'OTHER', architecture: 'ANY' })])

    await wrapper.setProps({ release: lastRelease(wrapper) })
    expect(wrapper.get('[data-testid="game-package-file-0-0"]').attributes('data-kind')).toBe('archive')

    await wrapper.get('[data-testid="game-add-link-0"]').trigger('click')
    expect(lastRelease(wrapper).links).toHaveLength(1)
  })

  it('prefills platform and architecture from the picked file name, but only while untouched', async () => {
    const release = { ...createGameRelease(), packages: [createGamePackage(), { ...createGamePackage(), platform: 'LINUX' as const }] }
    const wrapper = mountCard(release)
    const fields = wrapper.findAllComponents(MediaAssetFieldStub)

    fields[0]!.vm.$emit('asset-picked', { id: '9', originalFilename: 'Game-Win64.zip' })
    expect(lastRelease(wrapper).packages[0]).toMatchObject({ assetId: '9', platform: 'WINDOWS', architecture: 'X64' })

    fields[1]!.vm.$emit('asset-picked', { id: '10', originalFilename: 'Game-Win64.zip' })
    expect(lastRelease(wrapper).packages[1]).toMatchObject({ assetId: '10', platform: 'LINUX', architecture: 'X64' })
  })

  it('keeps the picked file when the field reports the id and the file name back to back', () => {
    // 与真实文件框一致：先 update:modelValue 再 asset-picked，中间父组件还没把新 props 传下来
    const wrapper = mountCard({ ...createGameRelease(), packages: [createGamePackage()] })
    const field = wrapper.findComponent(MediaAssetFieldStub)

    field.vm.$emit('update:modelValue', '9')
    field.vm.$emit('asset-picked', { id: '9', originalFilename: 'Game-Android.apk' })

    expect(lastRelease(wrapper).packages[0]).toMatchObject({ assetId: '9', platform: 'ANDROID' })
  })

  it('names a pasted cloud-drive link after its site when the name is still empty', async () => {
    const release = { ...createGameRelease(), links: [createGameDownloadLink(), { ...createGameDownloadLink(), label: '我的备份' }] }
    const wrapper = mountCard(release)

    await wrapper.get('[data-testid="game-link-url-0-0"]').setValue('https://pan.quark.cn/s/abc')
    expect(lastRelease(wrapper).links[0]).toMatchObject({ url: 'https://pan.quark.cn/s/abc', label: '夸克网盘' })

    await wrapper.get('[data-testid="game-link-url-0-1"]').setValue('https://pan.quark.cn/s/def')
    expect(lastRelease(wrapper).links[1]).toMatchObject({ url: 'https://pan.quark.cn/s/def', label: '我的备份' })
  })

  it('explains field problems in game terms', () => {
    const release = { ...createGameRelease(), versionName: '1.0', packages: [createGamePackage()], links: [createGameDownloadLink()] }
    const wrapper = mountCard(release, [
      { path: 'game.releases.0.versionName', code: 'duplicate' },
      { path: 'game.releases.0.packages.0.assetId', code: 'required' },
      { path: 'game.releases.0.links.0.url', code: 'host_not_allowed' },
      { path: 'game.releases.0.links.0.extractionCode', code: 'invalid' }
    ])

    const text = wrapper.text()
    expect(text).toContain('版本号重复了')
    expect(text).toContain('请选择或上传文件，或删除这一行。')
    expect(text).toContain('暂不支持这个网站的链接')
    expect(text).toContain('提取码不能包含空格。')
  })

  it('moves and removes the release through its parent', async () => {
    const wrapper = mountCard(createGameRelease())

    await wrapper.get('[data-testid="game-release-remove-0"]').trigger('click')
    expect(wrapper.emitted('remove')).toHaveLength(1)
    expect(wrapper.find('button[disabled][aria-label="上移版本"]').exists()).toBe(true)
  })

  it('stops adding files at the per-release limit', () => {
    const packages = Array.from({ length: GAME_LIMITS.packagesPerRelease }, (_, index) => createGamePackage(String(index + 1)))
    const wrapper = mountCard({ ...createGameRelease(), packages })

    expect(wrapper.get('[data-testid="game-add-package-0"]').attributes('disabled')).toBeDefined()
  })

  it('renders inline download condition for game packages and emits updates', () => {
    const release = { ...createGameRelease(), packages: [createGamePackage('pkg-88')] }
    const wrapper = mount(GameReleaseCard, {
      props: {
        release,
        index: 0,
        count: 1,
        issues: [],
        downloadSettings: { resources: [{ assetId: 'pkg-88', policy: 'PASS' }], ebookPolicy: 'ALLOW' }
      },
      global
    })

    const policySelect = wrapper.findAllComponents(UMdSelectStub).find(item => item.props('testId') === 'game-package-policy-0-0')!
    expect(policySelect.props('modelValue')).toBe('PASS')
    policySelect.vm.$emit('update:modelValue', 'REPLY')
    expect(wrapper.emitted('update:downloadPolicy')).toEqual([['pkg-88', 'REPLY']])
  })
})

describe('GameContentEditor', () => {
  function mountEditor(props: Partial<{ releases: GameReleaseDraft[], issues: ContentDraftValidationIssue[], linkHosts: string[] }> = {}) {
    return mount(GameContentEditor, {
      props: { developer: '', engine: '', releaseDate: '', releases: [createGameRelease()], issues: [], linkHosts: [], ...props },
      global
    })
  }

  it('tells authors which cloud drives are supported, by name', () => {
    const wrapper = mountEditor({ linkHosts: ['pan.baidu.com', 'yun.baidu.com', 'files.example.com'] })

    // 同一网盘的多个域名只列一次，名字之间有分隔
    expect(wrapper.get('[data-testid="game-supported-hosts"]').text()).toBe('支持的网盘：百度网盘和files.example.com')
  })

  it('adds, reorders and removes releases immutably', async () => {
    const first = { ...createGameRelease(), versionName: '1.0' }
    const second = { ...createGameRelease(), versionName: '2.0' }
    const wrapper = mountEditor({ releases: [first, second] })

    await wrapper.get('[data-testid="game-add-release"]').trigger('click')
    expect((wrapper.emitted('update:releases')!.at(-1)![0] as GameReleaseDraft[])).toHaveLength(3)

    wrapper.findAllComponents(GameReleaseCard)[1]!.vm.$emit('move', -1)
    expect((wrapper.emitted('update:releases')!.at(-1)![0] as GameReleaseDraft[]).map(item => item.versionName)).toEqual(['2.0', '1.0'])

    wrapper.findAllComponents(GameReleaseCard)[0]!.vm.$emit('remove')
    expect((wrapper.emitted('update:releases')!.at(-1)![0] as GameReleaseDraft[]).map(item => item.versionName)).toEqual(['2.0'])
  })

  it('offers a first release when there is none and shows the submit requirement', async () => {
    const wrapper = mountEditor({ releases: [], issues: [{ path: 'game.releases', code: 'required' }] })

    expect(wrapper.get('[data-testid="game-releases-issue"]').text()).toBe('提交审核前至少添加一个下载资源（资源文件或网盘链接）。')
    await wrapper.get('[data-testid="game-empty-add"]').trigger('click')
    expect((wrapper.emitted('update:releases')!.at(-1)![0] as GameReleaseDraft[])).toHaveLength(1)
  })

  it('edits the game information fields', async () => {
    const wrapper = mountEditor()

    await wrapper.get('[data-testid="game-developer"]').setValue('小工作室')
    await wrapper.get('[data-testid="game-engine"]').setValue('Godot')

    expect(wrapper.emitted('update:developer')).toEqual([['小工作室']])
    expect(wrapper.emitted('update:engine')).toEqual([['Godot']])
  })
})
