/**
 * 装扮在各处的画法：头衔徽章按头衔色给出深浅两套看得清的颜色；头像框是盖在头像外圈、
 * 不挡点击、不进无障碍树的装饰；没有就什么都不画。预览按种类画出戴在自己身上的样子。
 */
import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import AvatarFrameOverlay from '../../../app/components/decoration/AvatarFrameOverlay.vue'
import DecorationPreview from '../../../app/components/decoration/DecorationPreview.vue'
import UserTitleBadge from '../../../app/components/decoration/UserTitleBadge.vue'
import ProfileHero from '../../../app/components/shared/ProfileHero.vue'

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' } } }

describe('decoration display', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('draws a title badge with readable colors for both modes', () => {
    const badge = mount(UserTitleBadge, { props: { title: { text: '元老', color: '#c27c00' } } })

    expect(badge.text()).toBe('元老')
    const style = badge.get('[data-testid="user-title-badge"]').attributes('style') ?? ''
    for (const variable of ['--title-fg-light', '--title-bg-light', '--title-fg-dark', '--title-bg-dark']) {
      expect(style).toMatch(new RegExp(`${variable}: #[0-9a-f]{6}`))
    }
    expect(mount(UserTitleBadge, { props: { title: null } }).find('[data-testid="user-title-badge"]').exists()).toBe(false)
  })

  it('lays the frame over the avatar as pure decoration', () => {
    const frame = mount(AvatarFrameOverlay, { props: { src: '/api/uploads/frames/sakura.png' } }).get('[data-testid="avatar-frame"]')

    expect(frame.attributes('alt')).toBe('')
    expect(frame.attributes('aria-hidden')).toBe('true')
    expect(frame.classes()).toContain('pointer-events-none')
    expect(mount(AvatarFrameOverlay, { props: { src: null } }).find('[data-testid="avatar-frame"]').exists()).toBe(false)
  })

  it('previews each kind the way it will look', () => {
    const frame = mount(DecorationPreview, {
      props: { item: { kind: 'AVATAR_FRAME', imageUrl: '/api/uploads/frames/sakura.png', titleText: null, color: null }, avatarUrl: '/me.png' },
      global
    })
    expect(frame.get('[data-testid="avatar-frame"]').attributes('src')).toBe('/api/uploads/frames/sakura.png')
    expect(frame.get('img').attributes('src')).toBe('/me.png')

    const title = mount(DecorationPreview, {
      props: { item: { kind: 'USER_TITLE', imageUrl: null, titleText: '元老', color: '#c27c00' }, nickname: '小马' },
      global
    })
    expect(title.text()).toContain('小马')
    expect(title.get('[data-testid="user-title-badge"]').text()).toBe('元老')
  })

  it('dresses the profile hero with the frame and the title', () => {
    const hero = mount(ProfileHero, {
      props: {
        profile: {
          id: '7', nickname: '小马', avatar: '/me.png', level: 3,
          decorations: {
            avatarFrame: { itemId: '3', name: '樱花', imageUrl: '/api/uploads/frames/sakura.png' },
            title: { itemId: '5', name: '元老', text: '元老', color: '#c27c00' }
          }
        }
      },
      global
    })

    expect(hero.get('[data-testid="avatar-frame"]').attributes('src')).toBe('/api/uploads/frames/sakura.png')
    expect(hero.get('[data-testid="user-title-badge"]').text()).toBe('元老')
    const bare = mount(ProfileHero, { props: { profile: { id: '8', nickname: '路人', level: 1 } }, global })
    expect(bare.find('[data-testid="avatar-frame"]').exists()).toBe(false)
    expect(bare.find('[data-testid="user-title-badge"]').exists()).toBe(false)
  })
})
