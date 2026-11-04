import { mount } from '@vue/test-utils'
import MusicCoverArt from '../../../app/components/content/music/MusicCoverArt.vue'

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

describe('MusicCoverArt', () => {
  it('fills the square with the cover instead of shrinking a wide image into it', () => {
    // 老站迁来的封面大多是 16:9：整张缩进方框会上下空一大块，所以铺满、裁掉两边
    const wrapper = mount(MusicCoverArt, { props: { url: '/api/uploads/cover.png', alt: '何为英雄？' }, global })
    const images = wrapper.findAll('img')

    expect(wrapper.classes()).toEqual(expect.arrayContaining(['aspect-square', 'overflow-hidden']))
    expect(images).toHaveLength(1)
    expect(images[0]!.attributes()).toMatchObject({ src: '/api/uploads/cover.png', alt: '何为英雄？' })
    expect(images[0]!.classes()).toEqual(expect.arrayContaining(['size-full', 'object-cover']))
  })

  it('shows the note placeholder when the cover fails to load, and tries again for a new cover', async () => {
    const wrapper = mount(MusicCoverArt, { props: { url: '/api/uploads/cover.png', alt: '何为英雄？' }, global })

    await wrapper.get('img').trigger('error')
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.find('[data-testid="music-cover-placeholder"]').exists()).toBe(true)

    await wrapper.setProps({ url: '/api/uploads/other.png' })
    expect(wrapper.get('img').attributes('src')).toBe('/api/uploads/other.png')
  })

  it('shows the placeholder when the work has no cover', () => {
    const wrapper = mount(MusicCoverArt, { props: { url: '', alt: '何为英雄？' }, global })

    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.find('[data-testid="music-cover-placeholder"]').exists()).toBe(true)
  })
})
