import { afterEach, beforeEach, vi } from 'vitest'
import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

/**
 * 全局 $fetch 桩：默认抛出"未配置"错误，逼测试显式 stub。
 * 在单测里通过 (globalThis as any).$fetch = vi.fn(...) 重新赋值即可；
 * 这里只是确保 import 期就能解析到 $fetch 而不会因为 undefined 中断。
 */
// 第三方播放器 mock（artplayer + danmuku 插件）
import './mocks/artplayer'
import './mocks/artplayer-danmuku'

const defaultFetchMock = vi.fn(async () => {
  throw new Error('globalThis.$fetch is not stubbed in this test')
})
;(globalThis as Record<string, unknown>).$fetch = defaultFetchMock

// Component tests exercise placeholder and NuxtLink anchors. Prevent happy-dom from starting
// a real document navigation after the assertion has completed and its frame is being torn down.
if (typeof document !== 'undefined') {
  document.addEventListener('click', (event) => {
    const target = event.target
    if (target instanceof Element && target.closest('a[href]')) event.preventDefault()
  }, true)
}

beforeEach(() => {
  setActivePinia(createPinia())
  if (typeof document !== 'undefined' && !document.getElementById('teleports')) {
    const target = document.createElement('div')
    target.id = 'teleports'
    document.body.append(target)
  }
})

// Unmount before restoring mocks: otherwise watchers and animations from previous
// cases keep reacting to shared fixtures and can outlive the worker's console RPC.
enableAutoUnmount((unmountAll) => {
  afterEach(async () => {
    unmountAll()
    await flushPromises()
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    defaultFetchMock.mockClear()
    ;(globalThis as Record<string, unknown>).$fetch = defaultFetchMock
  })
})
