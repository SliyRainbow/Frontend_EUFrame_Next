import { vi } from 'vitest'

/**
 * artplayer 桩件：happy-dom 不实现完整的 HTMLMediaElement，让真 artplayer 初始化会报错。
 * 在单元测试中我们只关心 VideoPlayerPanel 的静态 fallback 与对外契约，因此用最小桩件替换。
 *
 * 同时把最近一次创建的实例暴露到 globalThis，让测试可以触发 fullscreen 事件并断言 plugin 行为：
 *   const inst = (globalThis as any).__lastMockArtplayer
 *   inst.emit('fullscreen', true)
 */
vi.mock('artplayer', () => {
  class MockArtplayer {
    container: unknown
    url: string
    currentTime: number
    plugins: Record<string, unknown>
    private listeners: Map<string, Set<(...args: unknown[]) => void>>
    constructor(options: {
      container?: unknown
      url?: string
      plugins?: Array<(art: unknown) => unknown>
    }) {
      this.container = options?.container ?? null
      this.url = options?.url ?? ''
      this.currentTime = 0
      this.listeners = new Map()
      this.plugins = {}
      // 模拟 artplayer 实际行为：依次执行注册的 plugin factory，并把返回对象按 name 注入到 instance.plugins
      if (Array.isArray(options?.plugins)) {
        for (const factory of options.plugins) {
          if (typeof factory !== 'function') continue
          try {
            const plugin = factory(this) as { name?: string } | undefined
            if (plugin && typeof plugin === 'object' && typeof plugin.name === 'string') {
              this.plugins[plugin.name] = plugin
            }
          } catch (_err) {
            // 测试中忽略 plugin 初始化错误
          }
        }
      }
      ;(globalThis as Record<string, unknown>).__lastMockArtplayer = this
    }
    destroy() {
      this.listeners.clear()
      this.plugins = {}
    }
    on(event: string, handler: (...args: unknown[]) => void) {
      if (!this.listeners.has(event)) {
        this.listeners.set(event, new Set())
      }
      this.listeners.get(event)!.add(handler)
    }
    emit(event: string, ...args: unknown[]) {
      const handlers = this.listeners.get(event)
      if (!handlers) return
      handlers.forEach((handler) => handler(...args))
    }
    once(event: string, handler: (...args: unknown[]) => void) {
      const onceHandler = (...args: unknown[]) => {
        handler(...args)
        this.listeners.get(event)?.delete(onceHandler)
      }
      this.on(event, onceHandler)
    }
  }
  return { default: MockArtplayer }
})
