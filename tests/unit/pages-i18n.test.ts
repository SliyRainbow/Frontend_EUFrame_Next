import zhCN from '../../app/i18n/locales/zh-CN'
import enUS from '../../app/i18n/locales/en-US'

describe('pages i18n namespace', () => {
  it('zh-CN provides a shared empty-state message', () => {
    expect(zhCN.pages.common.empty).toBe('暂无可展示的内容')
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

  it('zh-CN describes the storefront card in buyer terms', () => {
    expect(zhCN.pages.market.filters.all).toBe('全部')
    expect(zhCN.pages.market.card.soldOut).toBe('已售罄')
    expect(zhCN.pages.market.card.from).toBe('起')
  })

  it('en-US mirrors the same key shape', () => {
    expect(enUS.pages.common.empty).toBeTypeOf('string')
    expect(enUS.pages.video.title).toBeTypeOf('string')
    expect(enUS.pages.community.title).toBeTypeOf('string')
    expect(enUS.pages.market.card.soldOut).toBeTypeOf('string')
    expect(enUS.pages.market.detail.skus).toBeTypeOf('string')
  })
})
