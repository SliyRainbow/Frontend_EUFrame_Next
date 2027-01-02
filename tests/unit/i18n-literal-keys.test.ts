/**
 * 代码里写死的翻译键都要在两种语言里存在。
 *
 * 镜像测试只保证中英文的键结构一致；一个两边都没有的键（比如曾经的 common.retry）会原样显示在界面上，
 * 只有这里能抓到。只查写死的完整键（`t('a.b.c')`），拼接出来的键由各自页面的测试覆盖。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import enUS from '../../app/i18n/locales/en-US'
import enUSAdmin from '../../app/i18n/locales/en-US/admin'
import enUSMerchant from '../../app/i18n/locales/en-US/merchant'
import zhCN from '../../app/i18n/locales/zh-CN'
import zhCNAdmin from '../../app/i18n/locales/zh-CN/admin'
import zhCNMerchant from '../../app/i18n/locales/zh-CN/merchant'

const fullZhCN = { ...zhCN, ...zhCNAdmin, ...zhCNMerchant }
const fullEnUS = { ...enUS, ...enUSAdmin, ...enUSMerchant }

const APP_DIR = join(__dirname, '../../app')
const LITERAL_KEY = /(?<![\w.])\$?t\(\s*'([a-zA-Z][\w-]*(?:\.[\w-]+)+)'\s*[,)]/g

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === 'i18n' ? [] : sourceFiles(path)
    return /\.(vue|ts)$/.test(name) ? [path] : []
  })
}

function resolve(messages: unknown, key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) =>
    node !== null && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined, messages)
}

describe('literal translation keys', () => {
  it('exist in both languages', () => {
    const missing: string[] = []
    for (const file of sourceFiles(APP_DIR)) {
      const source = readFileSync(file, 'utf8')
      for (const match of source.matchAll(LITERAL_KEY)) {
        const key = match[1]!
        for (const [locale, messages] of [['zh-CN', fullZhCN], ['en-US', fullEnUS]] as const) {
          if (typeof resolve(messages, key) !== 'string') missing.push(`${relative(APP_DIR, file)} ${locale}: ${key}`)
        }
      }
    }
    expect(missing).toEqual([])
  })
})
