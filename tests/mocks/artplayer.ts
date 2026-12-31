import { vi } from 'vitest'

/**
 * artplayer 桩件：happy-dom 不实现完整的 HTMLMediaElement，让真 artplayer 初始化会报错。
 * 在单元测试中我们只关心 VideoPlayerPanel 的静态 fallback 与对外契约，因此用最小桩件替换。
 *
 * 同时把最近一次创建的实例暴露到 globalThis，让测试可以触发 fullscreen 事件并断言 plugin 行为：
 *   const inst = (globalThis as any).__lastMockArtplayer
 *   inst.emit('fullscreen', true)
 * 构造参数留在 inst.option；字幕与设置项按真播放器的接口记下来（subtitle.switch 是 spy）。
 */
vi.mock('artplayer', () => {
  type MockSetting = Record<string, unknown> & { name?: string }
  // 不依赖全局 document：这个桩件在测试文件顶部的 vi.mock 工厂里跑，取全局可能太早
  const doc = globalThis.document as unknown as { createElement: (tag: string) => HTMLElement }

  class MockArtplayer {
    container: unknown
    url: string
    poster: string
    currentTime: number
    notice = { show: '' }
    option: Record<string, unknown>
    plugins: Record<string, unknown>
    video: HTMLVideoElement
    /** 真播放器也是把元素表挂在这里（网页全屏时 $player 会被挪进 body），见 ArtplayerInstance.template */
    template: { $player: HTMLElement }
    subtitle: { show: boolean, url: string, switch: ReturnType<typeof vi.fn> }
    setting: {
      list: MockSetting[]
      find: (name: string) => MockSetting | undefined
      update: (setting: MockSetting) => MockSetting
      remove: (name: string) => void
    }

    switchUrl: ReturnType<typeof vi.fn>
    private paused = true
    play = vi.fn(async () => { this.paused = false })
    pause = vi.fn(() => { this.paused = true })
    get playing() { return !this.paused }
    private listeners: Map<string, Set<(...args: unknown[]) => void>>
    constructor(options: {
      container?: unknown
      url?: string
      poster?: string
      subtitle?: { url?: string }
      settings?: MockSetting[]
      plugins?: Array<(art: unknown) => unknown>
    }) {
      this.option = options ?? {}
      this.container = options?.container ?? null
      this.url = options?.url ?? ''
      this.poster = options?.poster ?? ''
      this.currentTime = 0
      this.listeners = new Map()
      this.plugins = {}
      this.video = doc.createElement('video') as HTMLVideoElement
      // 真播放器会在容器里建出 <div class="art-video-player">；弹幕插件把发射器插在它里面。
      // 测试要靠这个元素验证游客标记（data-guest）与发射器输入框的状态。
      const $player = doc.createElement('div')
      $player.className = 'art-video-player'
      if (this.container instanceof Node) (this.container as Node).appendChild($player)
      this.template = { $player }
      this.subtitle = {
        show: Boolean(options?.subtitle?.url),
        url: options?.subtitle?.url ?? '',
        switch: vi.fn(async (url: string) => {
          this.subtitle.url = url
          return url
        })
      }
      const settings: MockSetting[] = [...(options?.settings ?? [])]
      this.setting = {
        list: settings,
        find: name => settings.find(setting => setting.name === name),
        update: (setting) => {
          const index = settings.findIndex(item => item.name === setting.name)
          if (index >= 0) settings[index] = setting
          else settings.push(setting)
          return setting
        },
        // 与真播放器一样：删不存在的设置项会抛错
        remove: (name) => {
          const index = settings.findIndex(item => item.name === name)
          if (index < 0) throw new Error(`Can't find [${name}] in the [setting]`)
          settings.splice(index, 1)
        }
      }
      this.switchUrl = vi.fn(async (url: string) => {
        this.url = url
      })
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
      this.template.$player.remove()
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
      handlers.forEach(handler => handler(...args))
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
