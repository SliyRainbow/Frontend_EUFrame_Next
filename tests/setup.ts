import { vi } from 'vitest'

/**
 * 全局 $fetch 桩：默认抛出"未配置"错误，逼测试显式 stub。
 * 在单测里通过 (globalThis as any).$fetch = vi.fn(...) 重新赋值即可；
 * 这里只是确保 import 期就能解析到 $fetch 而不会因为 undefined 中断。
 */
;(globalThis as Record<string, unknown>).$fetch = vi.fn(async () => {
  throw new Error('globalThis.$fetch is not stubbed in this test')
})

// 第三方播放器 mock（artplayer + danmuku 插件）
import './mocks/artplayer'
import './mocks/artplayer-danmuku'
