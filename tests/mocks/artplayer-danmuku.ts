import { vi } from 'vitest'

/**
 * artplayer-plugin-danmuku 桩件。
 *
 * 把最近一次插件 options 与 plugin 实例暴露到 globalThis，方便测试断言：
 *   (globalThis as any).__lastDanmukuOptions   // 创建时传入的配置
 *   (globalThis as any).__lastDanmukuPlugin    // 实例化后的插件，带 emit spy
 */
vi.mock('artplayer-plugin-danmuku', () => ({
  default: (options: unknown) => {
    ;(globalThis as Record<string, unknown>).__lastDanmukuOptions = options
    return () => {
      const emit = vi.fn()
      const load = vi.fn(async () => undefined)
      const config = vi.fn()
      const plugin = { name: 'artplayerPluginDanmuku', emit, load, config, options }
      ;(globalThis as Record<string, unknown>).__lastDanmukuPlugin = plugin
      return plugin
    }
  }
}))
