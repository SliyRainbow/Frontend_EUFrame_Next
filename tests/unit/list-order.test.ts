/**
 * 乐观更新失败时把一项放回列表的顺序：与服务端同一个（时间倒序、同一时刻 id 大的在前），
 * id 超过 2^53 也按数值比，已经重新出现在列表里的不重复放。
 */
import { compareDecimalIds, newestFirst, reinsert } from '../../app/utils/list-order'

describe('list order', () => {
  it('compares decimal ids by value, beyond safe integers too', () => {
    expect(compareDecimalIds('9', '10')).toBeLessThan(0)
    expect(compareDecimalIds('9007199254740993', '9007199254740992')).toBeGreaterThan(0)
    expect(compareDecimalIds('42', '42')).toBe(0)
  })

  it('orders newest first and breaks ties by the larger id, whatever the fraction digits', () => {
    const order = newestFirst<{ id: string, at: string }>(item => item.at, item => item.id)
    const items = [
      { id: '1', at: '2026-09-25T01:00:00Z' },
      { id: '2', at: '2026-09-25T01:00:00.500Z' },
      { id: '3', at: '2026-09-25T01:00:00Z' }
    ]

    expect([...items].sort(order).map(item => item.id)).toEqual(['2', '3', '1'])
  })

  it('puts an item back in order and never twice', () => {
    const order = (left: number, right: number) => right - left
    const same = (left: number, right: number) => left === right

    expect(reinsert([9, 5, 1], 7, same, order)).toEqual([9, 7, 5, 1])
    expect(reinsert([9, 7, 5], 7, same, order)).toEqual([9, 7, 5])
  })
})
