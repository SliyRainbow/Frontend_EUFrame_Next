/**
 * i18n 结构镜像测试。
 *
 * 拆分到 4 个子模块（core / layout / account / content）后，zh-CN 和 en-US 必须保持
 * 完全一致的 key 树。任何一边新增/删除 key 都应同步——这个测试就是这道防线。
 *
 * 不比对**值**（一个中文一个英文，必然不同）；只比对**结构**：
 * 同样的对象路径、同样的叶子位置、同样的数组长度。
 */
import { describe, expect, it } from 'vitest'
import zhCN from '../../app/i18n/locales/zh-CN'
import enUS from '../../app/i18n/locales/en-US'

type Tree = string | string[] | { [k: string]: Tree }

function shape(node: unknown): unknown {
  if (Array.isArray(node)) {
    return { __array_length__: node.length }
  }
  if (node && typeof node === 'object') {
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(node).sort()) {
      out[key] = shape((node as Record<string, unknown>)[key])
    }
    return out
  }
  // 字符串叶子统一抹平为 'leaf'，让形状对比不被值打扰
  return typeof node === 'string' ? '<leaf>' : typeof node
}

function flatKeys(node: Tree, prefix = ''): string[] {
  if (Array.isArray(node)) return [prefix]
  if (typeof node === 'object' && node !== null) {
    return Object.keys(node).flatMap((k) => flatKeys((node as Record<string, Tree>)[k]!, prefix ? `${prefix}.${k}` : k))
  }
  return [prefix]
}

describe('i18n locale structures stay mirrored', () => {
  it('zh-CN and en-US share the same key shape', () => {
    expect(shape(zhCN)).toEqual(shape(enUS))
  })

  it('every zh-CN key has a matching en-US key', () => {
    const zhKeys = new Set(flatKeys(zhCN as Tree))
    const enKeys = new Set(flatKeys(enUS as Tree))

    const missingInEn = [...zhKeys].filter((k) => !enKeys.has(k))
    const missingInZh = [...enKeys].filter((k) => !zhKeys.has(k))

    expect(missingInEn).toEqual([])
    expect(missingInZh).toEqual([])
  })

  it('arrays (e.g. month names, weekdays) have identical lengths', () => {
    const monthsZh = (zhCN as { checkIn: { monthNames: string[] } }).checkIn.monthNames
    const monthsEn = (enUS as { checkIn: { monthNames: string[] } }).checkIn.monthNames
    expect(monthsZh.length).toBe(12)
    expect(monthsEn.length).toBe(12)

    const weekdaysZh = (zhCN as { checkIn: { weekdays: string[] } }).checkIn.weekdays
    const weekdaysEn = (enUS as { checkIn: { weekdays: string[] } }).checkIn.weekdays
    expect(weekdaysZh.length).toBe(7)
    expect(weekdaysEn.length).toBe(7)
  })
})
