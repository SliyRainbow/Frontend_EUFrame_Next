import { mount } from '@vue/test-utils'
import ContentDownloadDialog from '../../../app/components/content/detail/ContentDownloadDialog.vue'
import type { DownloadResourceGroup } from '../../../app/features/content/model/content-download'

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' }, Teleport: true } }

function groups(): DownloadResourceGroup[] {
  return [
    { key: 'video', labelKey: 'download.groups.video', resources: [
      { key: 'video:0', assetId: '1', kind: 'video', labelKey: 'download.resource.video', byteSize: 1048576 }
    ] },
    { key: 'cover', labelKey: 'download.groups.cover', resources: [
      { key: 'cover:0', assetId: '2', kind: 'image', labelKey: 'download.resource.cover', byteSize: 2048 }
    ] }
  ]
}

describe('ContentDownloadDialog', () => {
  it('excludes locked files from select-all and clears a selection when permission is revoked', async () => {
    const initial = groups()
    initial[1]!.resources[0]!.allowed = false
    initial[1]!.resources[0]!.policy = 'PASS'
    const wrapper = mount(ContentDownloadDialog, { props: { open: true, groups: initial }, global })
    expect(wrapper.findAll('[data-testid="download-resource-row"]')[1]!.attributes('disabled')).toBeDefined()
    await wrapper.get('[data-testid="download-toggle-all"]').trigger('click')
    await wrapper.get('[data-testid="download-toggle-all"]').trigger('click')
    await wrapper.get('[data-testid="download-confirm"]').trigger('click')
    expect((wrapper.emitted('download')![0]![0] as Array<{ assetId: string }>).map(item => item.assetId)).toEqual(['1'])
    const revoked = groups()
    revoked.forEach(group => group.resources.forEach(resource => { resource.allowed = false; resource.policy = 'DISABLED' }))
    await wrapper.setProps({ groups: revoked })
    expect(wrapper.get('[data-testid="download-confirm"]').attributes('disabled')).toBeDefined()
    expect(wrapper.findAll('[data-testid="download-resource-row"]').every(row => row.attributes('aria-pressed') === 'false')).toBe(true)
  })

  it('renders every resource but preselects only the first (primary) group', () => {
    const wrapper = mount(ContentDownloadDialog, { props: { open: true, groups: groups() }, global })
    const rows = wrapper.findAll('[data-testid="download-resource-row"]')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.attributes('aria-pressed')).toBe('true')
    expect(rows[1]!.attributes('aria-pressed')).toBe('false')
  })

  it('preselects EPUB without also downloading the alternative TXT and MOBI editions', async () => {
    const books: DownloadResourceGroup[] = [{ key: 'ebook', labelKey: 'download.groups.ebook', resources:
      (['EPUB', 'TXT', 'MOBI'] as const).map(format => ({ key: format, kind: 'document', labelKey: 'download.groups.ebook', labelText: format,
        byteSize: 0, ebook: { articleId: '42', format } })) }]
    const wrapper = mount(ContentDownloadDialog, { props: { open: true, groups: books }, global })
    expect(wrapper.findAll('[data-testid="download-resource-row"]').map(row => row.attributes('aria-pressed'))).toEqual(['true', 'false', 'false'])
    await wrapper.get('[data-testid="download-confirm"]').trigger('click')
    expect(wrapper.emitted('download')).toEqual([[[books[0]!.resources[0]]]])
  })

  it('emits download with only the selected resources', async () => {
    const wrapper = mount(ContentDownloadDialog, { props: { open: true, groups: groups() }, global })
    await wrapper.get('[data-testid="download-confirm"]').trigger('click')
    const selected = wrapper.emitted('download')![0]![0] as Array<{ assetId: string }>
    expect(selected.map(item => item.assetId)).toEqual(['1'])
  })

  it('toggling a resource adds it to the download selection', async () => {
    const wrapper = mount(ContentDownloadDialog, { props: { open: true, groups: groups() }, global })
    await wrapper.findAll('[data-testid="download-resource-row"]')[1]!.trigger('click')
    await wrapper.get('[data-testid="download-confirm"]').trigger('click')
    const selected = wrapper.emitted('download')![0]![0] as Array<{ assetId: string }>
    expect(selected.map(item => item.assetId).sort()).toEqual(['1', '2'])
  })

  it('select-all then confirm downloads every resource', async () => {
    const wrapper = mount(ContentDownloadDialog, { props: { open: true, groups: groups() }, global })
    await wrapper.get('[data-testid="download-toggle-all"]').trigger('click')
    await wrapper.get('[data-testid="download-confirm"]').trigger('click')
    const selected = wrapper.emitted('download')![0]![0] as Array<{ assetId: string }>
    expect(selected).toHaveLength(2)
  })

  it('shows an empty state and no confirm when there is nothing to download', () => {
    const wrapper = mount(ContentDownloadDialog, { props: { open: true, groups: [] }, global })
    expect(wrapper.find('[data-testid="download-empty"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="download-confirm"]').exists()).toBe(false)
  })

  it('emits close on cancel', async () => {
    const wrapper = mount(ContentDownloadDialog, { props: { open: true, groups: groups() }, global })
    await wrapper.get('[data-testid="download-cancel"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('only warns about running files when there are game files or links', () => {
    expect(mount(ContentDownloadDialog, { props: { open: true, groups: groups() }, global }).find('[data-testid="download-notice"]').exists()).toBe(false)
    expect(mount(ContentDownloadDialog, { props: { open: true, groups: gameGroups() }, global }).get('[data-testid="download-notice"]').text())
      .toContain('核对平台与系统架构')
  })
})

function archive(key: string, platform: string, architecture = 'ANY', labelText = `${platform}.zip`) {
  return { key, assetId: key, kind: 'archive' as const, labelKey: 'download.resource.archive', labelText, byteSize: 3 * 1024 * 1024, platform, architecture }
}

function gameGroups(links: DownloadResourceGroup['links'] = []): DownloadResourceGroup[] {
  return [
    { key: 'release-r1', labelKey: 'download.groups.archive', labelText: '1.2 · 2026/09/01', notes: '修复存档\n新增关卡',
      resources: [archive('win', 'WINDOWS', 'X64'), archive('patch', 'OTHER', 'ANY', 'patch.zip')], links },
    { key: 'cover', labelKey: 'download.groups.cover', resources: [
      { key: 'cover:0', assetId: 'c', kind: 'image', labelKey: 'download.resource.cover', byteSize: 2048 }
    ] }
  ]
}

describe('ContentDownloadDialog for games', () => {
  const baidu = { id: 'l1', label: '百度网盘', destination: 'pan.baidu.com', platform: 'ANDROID' }

  it('titles each release, shows what a file runs on and keeps the release notes folded', () => {
    const wrapper = mount(ContentDownloadDialog, { props: { open: true, groups: gameGroups() }, global })

    const release = wrapper.get('[data-testid="download-group-release-r1"]')
    expect(release.get('h3').text()).toBe('1.2 · 2026/09/01')
    expect(release.findAll('[data-testid="download-resource-target"]').map(item => item.text())).toEqual(['Windows · x64'])
    const notes = wrapper.get('[data-testid="download-notes-release-r1"]')
    expect(notes.element.tagName).toBe('DETAILS')
    expect(notes.text()).toContain('修复存档')
  })

  it('preselects one build and its extras, but leaves builds for different platforms to the reader', () => {
    const one = mount(ContentDownloadDialog, { props: { open: true, groups: gameGroups() }, global })
    expect(one.findAll('[data-testid="download-resource-row"]').map(row => row.attributes('aria-pressed'))).toEqual(['true', 'true', 'false'])

    const alternatives = gameGroups()
    alternatives[0]!.resources = [archive('win', 'WINDOWS'), archive('mac', 'MACOS'), archive('patch', 'OTHER')]
    const several = mount(ContentDownloadDialog, { props: { open: true, groups: alternatives }, global })
    expect(several.findAll('[data-testid="download-resource-row"]').every(row => row.attributes('aria-pressed') === 'false')).toBe(true)
  })

  it('asks for a cloud-drive link only when the reader clicks, and shows progress', async () => {
    const wrapper = mount(ContentDownloadDialog, { props: { open: true, groups: gameGroups([baidu]) }, global })

    expect(wrapper.get('[data-testid="download-link-l1"]').text()).toContain('pan.baidu.com · Android')
    expect(wrapper.find('[data-testid="download-link-l1"] a').exists()).toBe(false)
    await wrapper.get('[data-testid="download-link-reveal-l1"]').trigger('click')
    expect(wrapper.emitted('reveal-link')).toEqual([['l1']])

    await wrapper.setProps({ pendingLinkId: 'l1' })
    expect(wrapper.get('[data-testid="download-link-reveal-l1"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="download-link-reveal-l1"] [name="i-lucide-loader-circle"]').exists()).toBe(true)
  })

  it('shows a revealed link as a safe external anchor with a copyable code', async () => {
    const wrapper = mount(ContentDownloadDialog, {
      props: { open: true, groups: gameGroups([baidu]), revealed: { l1: { url: 'https://pan.baidu.com/s/1abc', extractionCode: 'qwer' } } },
      global
    })

    expect(wrapper.get('[data-testid="download-link-open-l1"]').attributes()).toMatchObject({
      href: 'https://pan.baidu.com/s/1abc', target: '_blank', rel: 'noopener noreferrer nofollow', referrerpolicy: 'no-referrer'
    })
    expect(wrapper.get('[data-testid="download-link-code-l1"]').text()).toContain('qwer')
    await wrapper.get('[data-testid="download-link-copy-l1"]').trigger('click')
    expect(wrapper.emitted('copy-code')).toEqual([['qwer']])
  })

  it('never binds a revealed address that is not https', () => {
    const wrapper = mount(ContentDownloadDialog, {
      props: { open: true, groups: gameGroups([baidu]), revealed: { l1: { url: 'javascript:alert(1)', extractionCode: '' } } },
      global
    })

    expect(wrapper.find('[data-testid="download-link-open-l1"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="download-link-code-l1"]').exists()).toBe(false)
  })

  it('offers only a close button when a game has nothing but cloud-drive links', () => {
    const wrapper = mount(ContentDownloadDialog, {
      props: { open: true, groups: [{ key: 'release-r1', labelKey: 'download.groups.archive', resources: [], links: [baidu] }] },
      global
    })

    expect(wrapper.find('[data-testid="download-empty"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="download-confirm"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="download-toggle-all"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="download-cancel"]').text()).toBe('关闭')
  })
})
