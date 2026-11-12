/**
 * 账户中心的统计行。
 *
 * 钉住三条口径：作品数用后端算好的 contentCount（而不是前端把各分区相加，
 * 后端加一种作品类型时这里不该跟着改），收藏数是三种收藏的总和，
 * 以及每格链到个人主页的哪个栏目。
 */
import { mount } from '@vue/test-utils'
import AccountStatsCard from '../../../app/components/account/AccountStatsCard.vue'
import { totalFavoriteCount, type UserProfileVO } from '../../../app/features/user/api/profile'

// vitest 不跑 Nuxt 的组件自动导入，所以 <NuxtLink> 要自己给个桩
const global = {
  stubs: {
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function profile(overrides: Partial<UserProfileVO> = {}): UserProfileVO {
  return {
    id: '7',
    nickname: '阿绫',
    avatar: null,
    banner: null,
    bio: null,
    ipLocation: null,
    role: 'USER',
    createdAt: '2026-01-01T00:00:00Z',
    level: 3,
    experience: 120,
    ...overrides
  }
}

function cellValue(wrapper: ReturnType<typeof mount>, key: string) {
  return wrapper.get(`[data-testid="account-stat-${key}"]`).text()
}

describe('AccountStatsCard', () => {
  it('shows one works count instead of a cell per section', () => {
    // 视频/图集/音乐各占一格对多数用户就是几个 0，既占地方又没信息量
    const wrapper = mount(AccountStatsCard, {
      props: { profile: profile({ contentCount: 6, videoCount: 6, galleryCount: 0, musicCount: 0 }) }, global
    })

    expect(cellValue(wrapper, 'articles')).toContain('6')
    expect(wrapper.find('[data-testid="account-stat-video"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="account-stat-gallery"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="account-stat-music"]').exists()).toBe(false)
  })

  it('trusts the server-side contentCount rather than adding the sections up', () => {
    // 后端加一种作品类型时，这里不该需要跟着改
    const wrapper = mount(AccountStatsCard, {
      props: { profile: profile({ contentCount: 11, videoCount: 1, galleryCount: 1 }) }, global
    })

    expect(cellValue(wrapper, 'articles')).toContain('11')
  })

  it('sums the three kinds of favourite into one cell', () => {
    const wrapper = mount(AccountStatsCard, {
      props: {
        profile: profile({ favoriteCount: 3, favoriteTopicCount: 4, favoriteProductCount: 2 })
      },
      global
    })

    expect(cellValue(wrapper, 'favorites')).toContain('9')
  })

  it('renders exactly the five cells', () => {
    const wrapper = mount(AccountStatsCard, { props: { profile: profile() }, global })

    for (const key of ['articles', 'posts', 'favorites', 'likes', 'followers']) {
      expect(wrapper.find(`[data-testid="account-stat-${key}"]`).exists()).toBe(true)
    }
    expect(wrapper.findAll('[data-testid^="account-stat-"]')).toHaveLength(5)
  })

  it('sends each countable cell to the matching tab on the public profile', () => {
    const wrapper = mount(AccountStatsCard, { props: { profile: profile({ id: '7' }) }, global })

    const href = (key: string) =>
      wrapper.get(`[data-testid="account-stat-${key}"]`).attributes('href')

    // 作品是主页默认栏目，不带 ?tab= —— 地址干净，也省一次 replace
    expect(href('articles')).toBe('/user/7')
    expect(href('posts')).toBe('/user/7?tab=posts')
    expect(href('favorites')).toBe('/user/7?tab=favorites')
    expect(href('followers')).toBe('/user/7?tab=followers')
  })

  it('renders the linked cells as real anchors', () => {
    const wrapper = mount(AccountStatsCard, { props: { profile: profile({ id: '7' }) }, global })

    expect(wrapper.get('[data-testid="account-stat-posts"]').element.tagName).toBe('A')
    expect(wrapper.get('[data-testid="account-stat-likes"]').element.tagName).toBe('DIV')
  })

  it('leaves 获赞 unlinked because no profile tab lists it', () => {
    // 获赞是累计指标而不是一份能翻的列表，与其硬塞个近似去处，不如别做成能点的
    const wrapper = mount(AccountStatsCard, { props: { profile: profile({ id: '7' }) }, global })

    const likes = wrapper.get('[data-testid="account-stat-likes"]')
    expect(likes.attributes('href')).toBeUndefined()
    expect(likes.element.tagName).toBe('DIV')
  })

  it('renders plain cells until the profile id is known', () => {
    // profile 还没回来就拼 /user/undefined 是条死链
    const wrapper = mount(AccountStatsCard, { props: { profile: null }, global })

    expect(wrapper.findAll('a')).toHaveLength(0)
  })

  it('falls back to zero before the profile arrives', () => {
    const wrapper = mount(AccountStatsCard, { props: { profile: null }, global })

    expect(cellValue(wrapper, 'articles')).toContain('0')
    expect(cellValue(wrapper, 'favorites')).toContain('0')
  })
})

describe('totalFavoriteCount', () => {
  it('treats a missing count as zero rather than NaN', () => {
    // 后端没部署商城时 favoriteProductCount 根本不会下发
    expect(totalFavoriteCount(profile({ favoriteCount: 2 }))).toBe(2)
    expect(totalFavoriteCount(profile())).toBe(0)
    expect(totalFavoriteCount(null)).toBe(0)
  })
})
