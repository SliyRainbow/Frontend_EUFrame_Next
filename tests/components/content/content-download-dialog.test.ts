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
  it('renders every resource but preselects only the first (primary) group', () => {
    const wrapper = mount(ContentDownloadDialog, { props: { open: true, groups: groups() }, global })
    const rows = wrapper.findAll('[data-testid="download-resource-row"]')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.attributes('aria-pressed')).toBe('true')
    expect(rows[1]!.attributes('aria-pressed')).toBe('false')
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
    expect(wrapper.get('[data-testid="download-confirm"]').attributes('disabled')).toBeDefined()
  })

  it('emits close on cancel', async () => {
    const wrapper = mount(ContentDownloadDialog, { props: { open: true, groups: groups() }, global })
    await wrapper.get('[data-testid="download-cancel"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
