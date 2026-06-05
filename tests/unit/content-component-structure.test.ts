import { existsSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

const contentRoot = resolve(process.cwd(), 'app/components/content')
const pagesRoot = resolve(process.cwd(), 'app/pages')

describe('content component structure', () => {
  it('keeps content components grouped by responsibility', () => {
    expect(existsSync(resolve(contentRoot, 'common', 'PageHeader.vue'))).toBe(true)
    expect(existsSync(resolve(contentRoot, 'common', 'CardList.vue'))).toBe(true)
    expect(existsSync(resolve(contentRoot, 'common', 'CardWaterfall.vue'))).toBe(true)
    expect(existsSync(resolve(contentRoot, 'navigation', 'ChannelTabs.vue'))).toBe(true)
    expect(existsSync(resolve(contentRoot, 'cards', 'VideoCard.vue'))).toBe(true)
    expect(existsSync(resolve(contentRoot, 'cards', 'ReadingCard.vue'))).toBe(true)
    expect(existsSync(resolve(contentRoot, 'cards', 'ChartCard.vue'))).toBe(true)

    const looseVueComponents = readdirSync(contentRoot).filter((name) => name.endsWith('.vue'))
    expect(looseVueComponents).toEqual([])
  })

  it('keeps video index and detail pages as sibling routes', () => {
    expect(existsSync(resolve(pagesRoot, 'video', 'index.vue'))).toBe(true)
    expect(existsSync(resolve(pagesRoot, 'video', '[id].vue'))).toBe(true)
    expect(existsSync(resolve(pagesRoot, 'video.vue'))).toBe(false)
  })
})
