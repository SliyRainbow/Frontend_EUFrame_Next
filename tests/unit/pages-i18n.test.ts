import zhCN from '../../app/i18n/locales/zh-CN'
import enUS from '../../app/i18n/locales/en-US'

describe('pages i18n namespace', () => {
  it('zh-CN exposes common tabs, refresh, and empty messages', () => {
    expect(zhCN.pages.common.tabs.hot).toBe('热门推荐')
    expect(zhCN.pages.common.tabs.latest).toBe('最新发布')
    expect(zhCN.pages.common.tabs.recommend).toBe('为你推荐')
    expect(zhCN.pages.common.refresh).toBe('换一换')
    expect(zhCN.pages.common.empty).toBe('此频道正在建设中')
  })

  it('zh-CN provides title and description for every channel', () => {
    expect(zhCN.pages.video.title).toBe('视频')
    expect(zhCN.pages.video.description).toContain('影像')
    expect(zhCN.pages.gallery.title).toBe('图库')
    expect(zhCN.pages.music.title).toBe('音乐')
    expect(zhCN.pages.games.title).toBe('游戏')
    expect(zhCN.pages.literature.title).toBe('文学')
    expect(zhCN.pages.community.title).toBe('社区讨论')
    expect(zhCN.pages.market.title).toBe('周边商城')
  })

  it('zh-CN provides extra tabs for community and market', () => {
    expect(zhCN.pages.community.tabs.follow).toBe('我的关注')
    expect(zhCN.pages.market.tabs.new).toBe('上新')
    expect(zhCN.pages.market.tabs.sale).toBe('促销')
  })

  it('en-US mirrors the same key shape', () => {
    expect(enUS.pages.common.tabs.hot).toBeTypeOf('string')
    expect(enUS.pages.video.title).toBeTypeOf('string')
    expect(enUS.pages.community.tabs.follow).toBeTypeOf('string')
    expect(enUS.pages.market.tabs.sale).toBeTypeOf('string')
  })
})
