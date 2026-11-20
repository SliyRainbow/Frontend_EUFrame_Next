/**
 * 推荐的一个隐私开关：如实反映设置，配着它自己的说明；还没读到、正在保存（任一项）时都不能拨；
 * 拨动只往外发 change，保存与回滚归调用方。
 */
import { mount } from '@vue/test-utils'
import RecommendationPrivacySwitch from '../../../app/components/recommendation/RecommendationPrivacySwitch.vue'

describe('RecommendationPrivacySwitch', () => {
  it('shows the setting as it is with its own explanation and reports a flip', async () => {
    const wrapper = mount(RecommendationPrivacySwitch, {
      props: { privacyKey: 'personalizedEnabled', setting: { historyEnabled: true, personalizedEnabled: false }, saving: null }
    })

    // 测试环境没有注册 Material Web，selected 落成特性；浏览器里是 md-switch 的属性
    const control = wrapper.get('[data-testid="recommendation-privacy-personalizedEnabled"]')
    expect(control.attributes('selected')).toBe('false')
    expect(wrapper.text()).toContain('个性化推荐')
    expect(wrapper.text()).toContain('首页和分区')
    expect(wrapper.text()).toContain('公开内容轮换')

    ;(control.element as HTMLElement & { selected: boolean }).selected = true
    await control.trigger('change')
    expect(wrapper.emitted('change')).toEqual([['personalizedEnabled', true]])
  })

  it('stays locked until the setting is known and while any switch is being saved', async () => {
    const wrapper = mount(RecommendationPrivacySwitch, { props: { privacyKey: 'historyEnabled', setting: null, saving: null } })
    const locked = () => wrapper.get('md-switch').attributes('disabled') !== undefined
    expect(locked()).toBe(true)
    expect(wrapper.text()).toContain('记录浏览历史')

    // 接口是整份替换：另一个开关在保存时这一个也不能拨
    await wrapper.setProps({ setting: { historyEnabled: true, personalizedEnabled: true }, saving: 'personalizedEnabled' })
    expect(locked()).toBe(true)

    await wrapper.setProps({ saving: null })
    expect(locked()).toBe(false)
  })
})
