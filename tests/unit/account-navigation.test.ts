/**
 * 账户中心导航的事实源：左栏只放几项，相关的几页并成一项。
 *
 * 钉住：每一页的路由段只归一项、并成一项的点进去是第一页；内页、订单详情归它所在的那一项；
 * 未知路径回落到我的资产；已经在这一项的某个标签页上时点左栏不跳走；两种语言的文案都齐。
 */
import {
  ACCOUNT_MENU_ITEMS,
  ACCOUNT_WALLET_ITEM,
  accountRouteSegment,
  isOnAccountMenuItem,
  resolveAccountMenuItem,
  resolveVisibleAccountMenuItems
} from '../../app/config/accountNavigation'
import enUS from '../../app/i18n/locales/en-US'
import zhCN from '../../app/i18n/locales/zh-CN'

function message(source: Record<string, unknown>, key: string): unknown {
  return key.split('.').reduce<unknown>((node, segment) => (node as Record<string, unknown> | undefined)?.[segment], source)
}

function item(key: string) {
  const found = ACCOUNT_MENU_ITEMS.find(entry => entry.key === key)
  if (!found) throw new Error(`no menu item ${key}`)
  return found
}

describe('account navigation', () => {
  it('keeps the sidebar short by grouping related pages, each route owned by exactly one item', () => {
    expect(ACCOUNT_MENU_ITEMS.map(entry => entry.key)).toEqual([
      'wallet', 'growth', 'content-pass', 'appearance', 'orders', 'browsing', 'settings', 'merchant'
    ])
    expect(ACCOUNT_WALLET_ITEM.key).toBe('wallet')
    expect(ACCOUNT_MENU_ITEMS.filter(entry => entry.group === 'grid').map(entry => entry.key)).toEqual(['growth', 'content-pass', 'appearance', 'orders'])
    expect(ACCOUNT_MENU_ITEMS.filter(entry => entry.group === 'list').map(entry => entry.key)).toEqual(['browsing', 'settings', 'merchant'])
    expect(item('content-pass').pages).toBeUndefined()
    // 自己的外观：装扮在这里穿戴、也在这里买（装扮商城不进站点侧栏），主题自己做
    expect(item('appearance').pages?.map(page => page.key)).toEqual(['decorations', 'theme', 'decoration-shop'])
    // 售后总是从某张订单发起的：与订单并成一项，进去以后在主区顶上切换
    expect(item('orders').pages?.map(page => page.key)).toEqual(['orders', 'after-sales'])
    expect(item('browsing').pages?.map(page => page.key)).toEqual(['history', 'recommendation'])
    expect(item('settings').pages?.map(page => page.key)).toEqual(['profile', 'privacy', 'security', 'applications', 'moderation', 'addresses'])

    const segments = ACCOUNT_MENU_ITEMS.flatMap(entry => entry.pages?.map(page => page.key) ?? [entry.key])
    expect(new Set(segments).size).toBe(segments.length)
    for (const entry of ACCOUNT_MENU_ITEMS) {
      if (entry.pages) expect(entry.to).toBe(entry.pages[0]!.to)
      for (const page of entry.pages ?? []) expect(page.to).toBe(`/account/${page.key}`)
    }
  })

  it('highlights the item a page belongs to, including inner pages and order details', () => {
    expect(resolveAccountMenuItem('/account/security').key).toBe('settings')
    expect(resolveAccountMenuItem('/account/moderation').key).toBe('settings')
    expect(resolveAccountMenuItem('/account/content-pass').key).toBe('content-pass')
    expect(resolveAccountMenuItem('/account/decoration-shop').key).toBe('appearance')
    expect(resolveAccountMenuItem('/account/theme').key).toBe('appearance')
    expect(resolveAccountMenuItem('/account/addresses').key).toBe('settings')
    expect(resolveAccountMenuItem('/account/history').key).toBe('browsing')
    expect(resolveAccountMenuItem('/account/recommendation/interests').key).toBe('browsing')
    expect(resolveAccountMenuItem('/account/orders/42').key).toBe('orders')
    expect(resolveAccountMenuItem('/account/after-sales').key).toBe('orders')
    expect(resolveAccountMenuItem('/account/after-sales/77').key).toBe('orders')
    expect(accountRouteSegment('/account/after-sales/77')).toBe('after-sales')
    expect(accountRouteSegment('/account/recommendation/not-interested')).toBe('recommendation')
  })

  it('falls back to my assets for the hub and unknown paths', () => {
    expect(resolveAccountMenuItem('/account').key).toBe('wallet')
    expect(resolveAccountMenuItem('/account/nowhere').key).toBe('wallet')
  })

  it('stays put when the item is already open on one of its tabs, but leaves inner and detail pages', () => {
    expect(isOnAccountMenuItem(item('settings'), '/account/security')).toBe(true)
    expect(isOnAccountMenuItem(item('settings'), '/account/moderation')).toBe(true)
    expect(isOnAccountMenuItem(item('settings'), '/account/wallet')).toBe(false)
    expect(isOnAccountMenuItem(item('appearance'), '/account/decoration-shop')).toBe(true)
    expect(isOnAccountMenuItem(item('browsing'), '/account/recommendation/interests')).toBe(false)
    expect(isOnAccountMenuItem(item('orders'), '/account/orders')).toBe(true)
    expect(isOnAccountMenuItem(item('orders'), '/account/after-sales')).toBe(true)
    expect(isOnAccountMenuItem(item('orders'), '/account/orders/42')).toBe(false)
    expect(isOnAccountMenuItem(item('orders'), '/account/after-sales/77')).toBe(false)
  })

  it('has copy for every item, short grid label and tab in both languages', () => {
    const keys = ACCOUNT_MENU_ITEMS.flatMap(entry => [
      entry.labelKey,
      ...(entry.shortLabelKey ? [entry.shortLabelKey] : []),
      ...(entry.pages ?? []).map(page => page.labelKey)
    ])
    for (const locale of [zhCN, enUS]) {
      for (const key of keys) expect(typeof message(locale, key), key).toBe('string')
    }
  })

  it('prunes disabled subsystem entries and updates surviving tab entry routes cleanly', () => {
    const withoutDecorations = resolveVisibleAccountMenuItems({ decorations: false, userTheme: true })
    const appearance = withoutDecorations.find(entry => entry.key === 'appearance')!
    expect(appearance.to).toBe('/account/theme')
    expect(appearance.pages).toBeUndefined()

    const minimal = resolveVisibleAccountMenuItems({
      market: false,
      contentPass: false,
      decorations: false,
      userTheme: false
    })
    expect(minimal.map(entry => entry.key)).toEqual(['wallet', 'growth', 'browsing', 'settings'])
    expect(minimal.find(entry => entry.key === 'settings')!.pages?.map(page => page.key)).toEqual([
      'profile', 'privacy', 'security', 'applications', 'moderation'
    ])
  })
})
