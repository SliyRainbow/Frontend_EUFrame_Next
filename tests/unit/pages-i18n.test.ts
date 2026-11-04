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

  it('zh-CN provides extra tabs for community', () => {
    expect(zhCN.pages.community.tabs.follow).toBe('我的关注')
  })

  // 商城的 tabs.new / tabs.sale 曾是占位页 ChannelTabs 的装饰文案，没有任何筛选逻辑。
  // 店面落地后换成了真的按分类筛选，那两个 key 随占位页一起删了。
  it('zh-CN describes the storefront card in buyer terms', () => {
    expect(zhCN.pages.market.filters.all).toBe('全部')
    expect(zhCN.pages.market.card.soldOut).toBe('已售罄')
    expect(zhCN.pages.market.card.from).toBe('起')
  })

  it('en-US mirrors the same key shape', () => {
    expect(enUS.pages.common.tabs.hot).toBeTypeOf('string')
    expect(enUS.pages.video.title).toBeTypeOf('string')
    expect(enUS.pages.community.tabs.follow).toBeTypeOf('string')
    expect(enUS.pages.market.card.soldOut).toBeTypeOf('string')
    expect(enUS.pages.market.detail.skus).toBeTypeOf('string')
  })
})
