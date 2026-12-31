import { flushPromises, mount } from '@vue/test-utils'
import VideoPlayerPanel from '../../../app/components/content/detail/VideoPlayerPanel.vue'
import AuthorProfileCard from '../../../app/components/content/detail/AuthorProfileCard.vue'
import ContentRecommendationList from '../../../app/components/content/detail/ContentRecommendationList.vue'
import CommentPanel from '../../../app/components/content/detail/CommentPanel.vue'
import VideoEpisodeList from '../../../app/components/content/detail/VideoEpisodeList.vue'
import ArticleActionRail from '../../../app/components/content/common/ArticleActionRail.vue'
import AuthorCompactBar from '../../../app/components/content/detail/AuthorCompactBar.vue'
import type { ContentRecommendationItem } from '../../../app/types/content'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

const player = {
  provider: 'artplayer' as const,
  sourceUrl: '/demo.mp4',
  posterUrl: '/poster.svg',
  duration: '05:24',
  danmakuCount: 1,
  subtitles: []
}

const author = {
  id: 'exist',
  nickname: 'Exist',
  level: 1,
  bio: '该用户还没有填写简介~',
  coverUrl: '/cover.svg',
  avatarUrl: '/avatar.svg',
  followed: false,
  stats: [{ label: '粉丝', value: '2.8k' }]
}

const actions = [
  { key: 'like', label: '点赞', icon: 'i-lucide-thumbs-up', count: '22' },
  { key: 'favorite', label: '收藏', icon: 'i-lucide-star', count: '5' },
  { key: 'comment', label: '评论', icon: 'i-lucide-message-square', count: '1' },
  { key: 'download', label: '下载', icon: 'i-lucide-download' },
  { key: 'share', label: '分享', icon: 'i-lucide-share-2' }
]

const episodes = [
  { id: 'ep-1', title: '头的画法', duration: '12:45', active: true },
  { id: 'ep-2', title: '身体画法', duration: '12:45', active: false }
]

describe('video detail visual density', () => {
  beforeEach(() => vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false))
  afterEach(() => vi.restoreAllMocks())

  it('replaces failed author images and retries when the author image URLs change', async () => {
    const profile = mount(AuthorProfileCard, { global, props: { author } })
    const compact = mount(AuthorCompactBar, { global, props: { author } })
    await profile.get('[data-testid="author-cover-image"]').trigger('error')
    await profile.get('[data-testid="author-avatar-image"]').trigger('error')
    await compact.get('img[data-testid="author-compact-avatar"]').trigger('error')
    expect(profile.find('[data-testid="author-cover-fallback"]').exists()).toBe(true)
    expect(profile.find('[data-testid="author-avatar-fallback"]').exists()).toBe(true)
    expect(compact.find('img').exists()).toBe(false)
    const changed = { ...author, avatarUrl: '/new-avatar.svg', coverUrl: '/new-cover.svg' }
    await profile.setProps({ author: changed })
    await compact.setProps({ author: changed })
    expect(profile.get('[data-testid="author-cover-image"]').attributes('src')).toBe('/new-cover.svg')
    expect(profile.get('[data-testid="author-avatar-image"]').attributes('src')).toBe('/new-avatar.svg')
    expect(compact.get('img[data-testid="author-compact-avatar"]').attributes('src')).toBe('/new-avatar.svg')
  })

  it('gives the player and interaction bar stronger content-page weight', () => {
    const wrapper = mount(VideoPlayerPanel, { global, props: { player } })

    expect(wrapper.get('[data-testid="video-player-panel"]').classes()).toContain('rounded-[var(--md-sys-shape-extra-large)]')
    expect(wrapper.get('[data-testid="video-player-panel"]').classes()).not.toContain('shadow-lg')
    // artplayer rewrite 之后不再渲染独立的播放按钮——播放器自身接管，断言改为
    // host 元素就位 + skeleton 占位，避免与产品形态脱节。
    expect(wrapper.get('[data-testid="artplayer-host"]').classes()).toContain('absolute')
    expect(wrapper.find('[data-testid="danmaku-input-bar"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="danmaku-input"]').attributes('aria-label')).toBe('发个友善的弹幕见证当下')
    expect(wrapper.get('[data-testid="danmaku-input"]').element.parentElement?.classList.contains('danmaku-surface')).toBe(true)
    expect(wrapper.get('[data-testid="danmaku-send-button"]').text()).toBe('发射')
  })

  it('exposes a host element for Artplayer and accepts a danmaku list as an optional prop', () => {
    const wrapper = mount(VideoPlayerPanel, {
      global,
      props: {
        player,
        danmaku: [
          { text: '前排打卡', time: 1, color: '#ffffff', mode: 0 as const }
        ]
      }
    })

    expect(wrapper.get('[data-testid="artplayer-host"]').classes()).toEqual(
      expect.arrayContaining(['absolute', 'inset-0', 'h-full', 'w-full'])
    )
    expect(wrapper.find('[data-testid="video-player-panel"]').exists()).toBe(true)
    // 通过 isolation:isolate 把 artplayer 内部合成层封装住，避免溢出到外层 stacking context 压住 sidebar 弹层
    expect(wrapper.get('[data-testid="artplayer-container"]').classes()).toContain('isolate')
  })

  it('reloads the danmuku plugin when historical danmaku arrives after player initialization', async () => {
    const wrapper = mount(VideoPlayerPanel, {
      global,
      props: { player, danmaku: [] }
    })
    await flushPromises()

    const plugin = (globalThis as Record<string, unknown>).__lastDanmukuPlugin as {
      load?: ReturnType<typeof vi.fn>
    } | undefined
    expect(plugin?.load).toBeTruthy()

    const historical = [
      { text: 'history danmaku', time: 12.5, color: '#00FF00', mode: 1 as const }
    ]
    await wrapper.setProps({ danmaku: historical })
    await flushPromises()

    expect(plugin!.load).toHaveBeenCalledWith(historical)
  })

  it('shows the live watching count from the watching prop instead of danmaku count', () => {
    const wrapper = mount(VideoPlayerPanel, {
      global,
      props: { player, watching: 7 }
    })

    const countNode = wrapper.get('[data-testid="watching-count"]')
    expect(countNode.text()).toContain('7 人在看')
    expect(countNode.get('[name]').attributes('name')).toBe('i-mdi-account-multiple')
    expect(countNode.find('.animate-ping').exists()).toBe(false)
    // 弹幕数量另起一个独立的副标，避免再被误读为在看人数
    expect(wrapper.get('[data-testid="danmaku-count"]').text()).toContain('1')
  })

  it('exposes injectRemoteDanmaku and getCurrentTime so the page can drive STOMP-pushed danmaku', async () => {
    const wrapper = mount(VideoPlayerPanel, { global, props: { player, watching: 0 } })
    await flushPromises()

    const exposed = wrapper.vm as unknown as {
      injectRemoteDanmaku?: (payload: { text: string, color?: string, mode?: 0 | 1 | 2, time?: number }) => void
      getCurrentTime?: () => number
    }
    expect(typeof exposed.injectRemoteDanmaku).toBe('function')
    expect(typeof exposed.getCurrentTime).toBe('function')

    const plugin = (globalThis as Record<string, unknown>).__lastDanmukuPlugin as { emit?: ReturnType<typeof vi.fn> } | undefined
    expect(plugin?.emit).toBeTruthy()

    exposed.injectRemoteDanmaku!({ text: '远端推送', color: '#00ff00', mode: 1 as const, time: 8.2 })

    expect(plugin!.emit).toHaveBeenCalledWith(expect.objectContaining({ text: '远端推送', color: '#00ff00', mode: 1, time: 8.2 }))
  })

  it('emits danmaku-send only when the user typed something and the button is clicked', async () => {
    const wrapper = mount(VideoPlayerPanel, { global, props: { player } })
    const input = wrapper.get<HTMLInputElement>('[data-testid="danmaku-input"]')
    const button = wrapper.get('[data-testid="danmaku-send-button"]')

    await button.trigger('click')
    expect(wrapper.emitted('danmaku-send')).toBeUndefined()

    await input.setValue('  hello world  ')
    await button.trigger('click')

    expect(wrapper.emitted('danmaku-send')).toBeTruthy()
    // 默认样式（未触摸样式面板）：白色 + 滚动模式
    expect(wrapper.emitted('danmaku-send')![0]).toEqual([{ text: 'hello world', color: '#FFFFFF', mode: 0 }])
    expect(input.element.value).toBe('')
  })

  it('configures the danmuku plugin so its built-in emitter is hidden by default (revealed in fullscreen via CSS override)', async () => {
    mount(VideoPlayerPanel, { global, props: { player } })
    await flushPromises()

    const opts = (globalThis as Record<string, unknown>).__lastDanmukuOptions as Record<string, unknown> | undefined
    expect(opts).toBeTruthy()
    // emitter:false 让插件给 <div class="art-video-player"> 写上 data-danmuku-emitter="false"，
    // 配合插件自带 CSS：[data-danmuku-emitter='false'] .apd-emitter { display:none !important }。
    // 我们在 VideoPlayerPanel.vue 内再追加 .art-fullscreen / .art-fullscreen-web 下的覆盖规则，
    // 实现“仅全屏可见”的 B 站式体验，所以这里只断言 emitter 起步为 false。
    expect(opts!.emitter).toBe(false)
    // beforeEmit 必须为函数，保证全屏内置发射器提交时仍会触发 danmaku-send。
    expect(typeof opts!.beforeEmit).toBe('function')
  })

  it('locally injects a danmaku into the player via the plugin emit when the user sends from the external bar', async () => {
    const wrapper = mount(VideoPlayerPanel, { global, props: { player, canSendDanmaku: true } })
    await flushPromises()

    const plugin = (globalThis as Record<string, unknown>).__lastDanmukuPlugin as { emit?: ReturnType<typeof vi.fn> } | undefined
    expect(plugin?.emit).toBeTruthy()

    await wrapper.get<HTMLInputElement>('[data-testid="danmaku-input"]').setValue('打卡')
    await wrapper.get('[data-testid="danmaku-send-button"]').trigger('click')

    expect(plugin!.emit).toHaveBeenCalledTimes(1)
    // 默认样式：白色 + 滚动模式（mode 0）
    expect(plugin!.emit).toHaveBeenCalledWith(expect.objectContaining({ text: '打卡', mode: 0, color: '#FFFFFF' }))
    expect(wrapper.emitted('danmaku-send')).toBeTruthy()
    expect(wrapper.emitted('danmaku-send')![0]).toEqual([{ text: '打卡', color: '#FFFFFF', mode: 0 }])
  })

  it('lets the user pick mode + color from the style popover and emits them with danmaku-send', async () => {
    const wrapper = mount(VideoPlayerPanel, { global, props: { player, canSendDanmaku: true } })
    await flushPromises()

    const plugin = (globalThis as Record<string, unknown>).__lastDanmukuPlugin as { emit?: ReturnType<typeof vi.fn> } | undefined
    expect(plugin?.emit).toBeTruthy()

    // 打开样式面板
    await wrapper.get('[data-testid="danmaku-style-toggle"]').trigger('click')
    expect(wrapper.find('[data-testid="danmaku-style-panel"]').exists()).toBe(true)

    // 切到顶部模式 + 红色
    await wrapper.get('[data-testid="danmaku-mode-1"]').trigger('click')
    await wrapper.get('[data-testid="danmaku-color-#fe0302"]').trigger('click')

    await wrapper.get<HTMLInputElement>('[data-testid="danmaku-input"]').setValue('顶部红弹幕')
    await wrapper.get('[data-testid="danmaku-send-button"]').trigger('click')

    // 本地注入与 emit 给父组件的 payload 都带选中的样式
    expect(plugin!.emit).toHaveBeenCalledWith(expect.objectContaining({
      text: '顶部红弹幕',
      mode: 1,
      color: '#FE0302'
    }))
    expect(wrapper.emitted('danmaku-send')![0]).toEqual([{ text: '顶部红弹幕', color: '#FE0302', mode: 1 }])
  })

  it('replaces the input bar with a login/register prompt for guests and emits request-auth instead of danmaku-send', async () => {
    const wrapper = mount(VideoPlayerPanel, { global, props: { player, canSendDanmaku: false } })
    await flushPromises()

    const plugin = (globalThis as Record<string, unknown>).__lastDanmukuPlugin as { emit?: ReturnType<typeof vi.fn> } | undefined
    expect(plugin?.emit).toBeTruthy()

    // 游客状态下底部不再渲染原始输入框，改为渲染登录/注册引导块
    expect(wrapper.find('[data-testid="danmaku-input"]').exists()).toBe(false)
    const guestPrompt = wrapper.get('[data-testid="danmaku-input-guest"]')
    expect(guestPrompt.text()).toContain('请先')
    expect(guestPrompt.text()).toContain('登录')
    expect(guestPrompt.text()).toContain('注册')

    // 点击"登录"链接 → 触发 request-auth('login')
    await wrapper.get('[data-testid="danmaku-input-login-link"]').trigger('click')
    expect(wrapper.emitted('request-auth')).toBeTruthy()
    expect(wrapper.emitted('request-auth')![0]).toEqual(['login'])

    // 点击"注册"链接 → 触发 request-auth('register')
    await wrapper.get('[data-testid="danmaku-input-register-link"]').trigger('click')
    expect(wrapper.emitted('request-auth')![1]).toEqual(['register'])

    // 灰色"发送"按钮也只是触发 request-auth，绝不会触发 danmaku-send 或本地注入
    await wrapper.get('[data-testid="danmaku-send-button"]').trigger('click')
    expect(wrapper.emitted('request-auth')![2]).toEqual(['login'])
    expect(plugin!.emit).not.toHaveBeenCalled()
    expect(wrapper.emitted('danmaku-send')).toBeFalsy()
    await wrapper.setProps({ registrationAllowed: false })
    expect(wrapper.find('[data-testid="danmaku-input-register-link"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="danmaku-input-guest"]').text()).toBe('请先登录')
  })

  it('re-emits danmaku-send when the user submits via the artplayer-plugin-danmuku built-in emitter (fullscreen)', async () => {
    const wrapper = mount(VideoPlayerPanel, { global, props: { player, canSendDanmaku: true } })
    await flushPromises()

    const opts = (globalThis as Record<string, unknown>).__lastDanmukuOptions as Record<string, unknown> | undefined
    const beforeEmit = opts?.beforeEmit as ((danmu: { text?: string, color?: string, mode?: number }) => boolean | Promise<boolean>) | undefined
    expect(typeof beforeEmit).toBe('function')

    // 全屏发射器顶部的颜色 / 位置选择条会把 color/mode 也写进 danmu 对象，
    // 我们的 beforeEmit 应当读取并透传给父组件，与外部输入栏完全一致。
    const ok = await beforeEmit!({ text: '  全屏来的弹幕  ', color: '#FFD302', mode: 2 })
    // canSendDanmaku=true 时返回 true，让插件把弹幕注入到画面
    expect(ok).toBe(true)
    expect(wrapper.emitted('danmaku-send')).toBeTruthy()
    expect(wrapper.emitted('danmaku-send')![0]).toEqual([{ text: '全屏来的弹幕', color: '#FFD302', mode: 2 }])

    // 缺省颜色/模式时回退到白色 + 滚动
    const ok1 = await beforeEmit!({ text: '默认样式' })
    expect(ok1).toBe(true)
    expect(wrapper.emitted('danmaku-send')![1]).toEqual([{ text: '默认样式', color: '#FFFFFF', mode: 0 }])

    // 空文本不应触发 danmaku-send，但 hook 仍要让插件继续走（即返回 true）以免阻塞插件
    const ok2 = await beforeEmit!({ text: '   ' })
    expect(ok2).toBe(true)
    expect(wrapper.emitted('danmaku-send')!.length).toBe(2)
  })

  it('beforeEmit returns false for guests so the fullscreen built-in emitter cannot bypass the login gate', async () => {
    const wrapper = mount(VideoPlayerPanel, { global, props: { player, canSendDanmaku: false } })
    await flushPromises()

    const opts = (globalThis as Record<string, unknown>).__lastDanmukuOptions as Record<string, unknown> | undefined
    const beforeEmit = opts?.beforeEmit as ((danmu: { text?: string }) => boolean | Promise<boolean>) | undefined
    expect(typeof beforeEmit).toBe('function')

    const ok = await beforeEmit!({ text: '游客全屏发的' })
    // 返回 false 阻止插件把弹幕注入到画面
    expect(ok).toBe(false)
    // 不应再触发 danmaku-send（旧契约），改为触发 request-auth 让父组件唤起登录对话框
    expect(wrapper.emitted('danmaku-send')).toBeFalsy()
    expect(wrapper.emitted('request-auth')).toBeTruthy()
    expect(wrapper.emitted('request-auth')![0]).toEqual(['login'])
  })

  /**
   * 全屏发射器长在 artplayer 的播放器元素里（网页全屏时这个元素会被挪到 body）。
   * 桩件建的是 <div class="art-video-player">，这里照真插件补上发射器的输入框与发送按钮。
   */
  function emitterOf(wrapper: { get: (selector: string) => { element: Element } }) {
    const host = wrapper.get('[data-testid="artplayer-host"]').element
    const emitter = host.ownerDocument.createElement('div')
    emitter.className = 'apd-emitter'
    const input = host.ownerDocument.createElement('input')
    input.className = 'apd-input'
    const send = host.ownerDocument.createElement('div')
    send.className = 'apd-send'
    send.textContent = '发送'
    emitter.append(input, send)
    host.querySelector('.art-video-player')!.appendChild(emitter)
    return { player: host.querySelector('.art-video-player')!, input, send }
  }

  it('marks the player element itself for guests, not the outer container that fullscreen leaves behind', async () => {
    const wrapper = mount(VideoPlayerPanel, { global, props: { player, canSendDanmaku: false } })
    await flushPromises()
    const artplayer = (globalThis as Record<string, unknown>).__lastMockArtplayer as { emit?: (event: string) => void } | undefined
    const { player: playerElement, input } = emitterOf(wrapper)
    // 发射器是插件在 ready 之后才插进去的，照真实时序让它同步一次状态
    artplayer!.emit!('ready')
    await flushPromises()

    // 标记必须打在播放器元素上：置灰与鼠标禁止只能从它自己往下选到发射器，
    // 而网页全屏时它会被挪进 body，外层容器不再是它的祖先
    expect(playerElement.getAttribute('data-guest')).toBe('true')
    expect(wrapper.get('[data-testid="artplayer-host"]').attributes('data-guest')).toBeUndefined()
    expect(input.getAttribute('readonly')).toBe('readonly')
    expect(input.placeholder).toBe('请先登录或注册')

    // 登录后（父组件把 canSendDanmaku 翻成 true）标记与输入框都要恢复
    await wrapper.setProps({ canSendDanmaku: true })
    await flushPromises()
    expect(playerElement.hasAttribute('data-guest')).toBe(false)
    expect(input.hasAttribute('readonly')).toBe(false)
    expect(input.placeholder).not.toBe('请先登录或注册')
  })

  it('keeps syncing the emitter and gating sends while the player element sits in body (web fullscreen)', async () => {
    const wrapper = mount(VideoPlayerPanel, { global, props: { player, canSendDanmaku: false } })
    await flushPromises()
    const instance = (globalThis as Record<string, unknown>).__lastMockArtplayer as { emit?: (event: string) => void } | undefined
    expect(instance).toBeTruthy()
    const { player: playerElement, input, send } = emitterOf(wrapper)
    // 网页全屏：artplayer 把播放器元素挪进 body
    document.body.appendChild(playerElement)

    // 关弹幕：输入框即使在 body 里也要跟着变成只读 + 「已关闭弹幕」
    instance!.emit!('artplayerPluginDanmuku:hide')
    await flushPromises()
    expect(input.getAttribute('readonly')).toBe('readonly')
    expect(input.placeholder).toBe('已关闭弹幕')

    // 再开弹幕：游客仍然是只读，提示换成登录引导
    instance!.emit!('artplayerPluginDanmuku:show')
    await flushPromises()
    expect(input.getAttribute('readonly')).toBe('readonly')
    expect(input.placeholder).toBe('请先登录或注册')

    // 游客点发送 / 按回车：拦下来并唤起登录，插件的注入不能发生
    send.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(wrapper.emitted('request-auth')![0]).toEqual(['login'])
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(wrapper.emitted('request-auth')![1]).toEqual(['login'])
    const plugin = (globalThis as Record<string, unknown>).__lastDanmukuPlugin as { emit?: ReturnType<typeof vi.fn> } | undefined
    expect(plugin!.emit).not.toHaveBeenCalled()
    expect(wrapper.emitted('danmaku-send')).toBeFalsy()

    playerElement.remove()
  })

  it('lays out mobile actions in the footer dock and keeps the desktop rail sticky', () => {
    const wrapper = mount(ArticleActionRail, { global, props: { actions } })

    expect(wrapper.get('[data-testid="article-action-rail"]').classes()).toEqual(
      expect.arrayContaining(['flex', 'lg:sticky', 'lg:translate-x-3'])
    )
    expect(wrapper.get('[data-action-key="like"]').text()).toContain('22')
    expect(wrapper.get('[data-action-key="download"]').attributes('aria-label')).toBe('下载')
    expect(wrapper.get('[data-action-key="download"]').text()).toContain('下载')
  })

  it('uses outline action icons by default and filled icons when active', async () => {
    const wrapper = mount(ArticleActionRail, {
      global,
      props: { actions, activeKeys: [] }
    })

    expect(wrapper.get('[data-action-key="like"] [name]').attributes('name')).toBe('i-mdi-thumb-up-outline')
    expect(wrapper.get('[data-action-key="favorite"] [name]').attributes('name')).toBe('i-mdi-star-outline')
    expect(wrapper.get('[data-action-key="comment"] [name]').attributes('name')).toBe('i-mdi-message-text-outline')
    expect(wrapper.get('[data-action-key="share"] [name]').attributes('name')).toBe('i-mdi-share-variant-outline')
    expect(wrapper.get('[data-action-key="download"] [name]').attributes('name')).toBe('i-mdi-download-outline')

    await wrapper.setProps({ activeKeys: ['like', 'favorite'] })

    expect(wrapper.get('[data-action-key="like"] [name]').attributes('name')).toBe('i-mdi-thumb-up')
    expect(wrapper.get('[data-action-key="favorite"] [name]').attributes('name')).toBe('i-mdi-star')
  })

  it('drops filled like and favorite icon copies when toggles are deactivated', async () => {
    const wrapper = mount(ArticleActionRail, {
      attachTo: document.body,
      global,
      props: { actions, activeKeys: ['like', 'favorite'] }
    })

    await wrapper.setProps({ activeKeys: [] })

    const falling = Array.from(document.body.querySelectorAll<HTMLElement>('[data-testid="article-action-falling-icon"]'))
    expect(falling).toHaveLength(2)
    expect(falling.map(icon => icon.dataset.actionKey)).toEqual(expect.arrayContaining(['like', 'favorite']))
    for (const icon of falling) {
      expect(Number.isFinite(Number(icon.dataset.forceX))).toBe(true)
      expect(Number.isFinite(Number(icon.dataset.forceY))).toBe(true)
    }
    const byAction = new Map(falling.map(icon => [icon.dataset.actionKey, icon]))
    expect(byAction.get('like')?.querySelector('[name]')?.getAttribute('name')).toBe('i-mdi-thumb-up')
    expect(byAction.get('favorite')?.querySelector('[name]')?.getAttribute('name')).toBe('i-mdi-star')

    wrapper.unmount()
    expect(document.body.querySelectorAll('[data-testid="article-action-falling-icon"]')).toHaveLength(0)
  })

  it('does not emit disabled or busy actions and exposes toggle aria state', async () => {
    const wrapper = mount(ArticleActionRail, {
      global,
      props: {
        actions: [
          { key: 'like', label: '点赞', icon: 'i-lucide-thumbs-up', count: '2', toggle: true },
          { key: 'share', label: '分享', icon: 'i-lucide-share-2' }
        ],
        activeKeys: ['like'],
        busyKeys: ['like'],
        disabledKeys: ['share']
      }
    })
    const like = wrapper.get('[data-action-key="like"]')
    const share = wrapper.get('[data-action-key="share"]')
    expect(like.attributes()).toMatchObject({ 'aria-pressed': 'true', 'aria-busy': 'true', 'aria-disabled': 'true', 'disabled': '' })
    expect(share.attributes('aria-pressed')).toBeUndefined()
    expect(share.attributes('aria-disabled')).toBe('true')
    await like.trigger('click')
    await share.trigger('click')
    expect(wrapper.emitted('action')).toBeUndefined()
  })

  it('uses a compact author row for mobile video detail flow', () => {
    const wrapper = mount(AuthorCompactBar, { global, props: { author } })

    expect(wrapper.get('[data-testid="author-compact-bar"]').classes()).toEqual(
      expect.arrayContaining(['lg:hidden', 'rounded-[var(--md-sys-shape-extra-large)]', 'p-3', 'sm:p-4'])
    )
    expect(wrapper.find('[data-testid="author-cover-image"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="author-compact-avatar"]').classes()).toContain('size-11')
    const follow = wrapper.get('[data-testid="author-compact-follow"]')
    expect(follow.element.tagName).toBe('BUTTON')
    expect(follow.attributes('aria-pressed')).toBe('false')
    expect(follow.classes()).toContain('author-compact__cta')
    expect(wrapper.text()).toContain('Exist')
    expect(wrapper.text()).toContain('关注')
  })

  it('emits direct-message on the compact author row when the message icon is tapped', async () => {
    const wrapper = mount(AuthorCompactBar, { global, props: { author } })
    const trigger = wrapper.get('[data-testid="author-compact-message"]')
    expect(trigger.attributes('aria-label')).toBe('私信')
    await trigger.trigger('click')
    expect(wrapper.emitted('direct-message')).toHaveLength(1)
  })

  it('emits direct-message on the desktop author profile card when the message button is clicked', async () => {
    const wrapper = mount(AuthorProfileCard, { global, props: { author } })
    const trigger = wrapper.get('[data-testid="author-profile-message"]')
    expect(trigger.text()).toContain('私信')
    await trigger.trigger('click')
    expect(wrapper.emitted('direct-message')).toHaveLength(1)
  })

  it('emits compose-article and view-user-center on the desktop author profile and respects composeDisabled', async () => {
    const wrapper = mount(AuthorProfileCard, { global, props: { author, isSelf: true } })
    expect(wrapper.find('[data-testid="author-profile-follow"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="author-profile-message"]').exists()).toBe(false)
    const compose = wrapper.get('[data-testid="author-profile-compose"]')
    const userCenter = wrapper.get('[data-testid="author-profile-user-center"]')
    expect(compose.text()).toContain('发布文章')
    expect(compose.attributes('disabled')).not.toBe('true')
    expect(compose.attributes('aria-disabled')).toBeUndefined()
    expect(userCenter.text()).toContain('用户中心')
    await compose.trigger('click')
    await userCenter.trigger('click')
    expect(wrapper.emitted('compose-article')).toHaveLength(1)
    expect(wrapper.emitted('view-user-center')).toHaveLength(1)
    expect(wrapper.emitted('follow-toggle')).toBeUndefined()
    expect(wrapper.emitted('direct-message')).toBeUndefined()

    const disabledWrapper = mount(AuthorProfileCard, { global, props: { author, isSelf: true, composeDisabled: true } })
    const disabledCompose = disabledWrapper.get('[data-testid="author-profile-compose"]')
    expect(disabledCompose.attributes('disabled')).toBeDefined()
    expect(disabledCompose.attributes('aria-disabled')).toBe('true')
    await disabledCompose.trigger('click')
    expect(disabledWrapper.emitted('compose-article')).toBeUndefined()
  })

  it('emits compose-article and view-user-center on the compact bar and respects composeDisabled', async () => {
    const wrapper = mount(AuthorCompactBar, { global, props: { author, isSelf: true } })
    expect(wrapper.find('[data-testid="author-compact-follow"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="author-compact-message"]').exists()).toBe(false)
    const compose = wrapper.get('[data-testid="author-compact-compose"]')
    const userCenter = wrapper.get('[data-testid="author-compact-user-center"]')
    expect(compose.text()).toContain('发布文章')
    expect(compose.attributes('disabled')).not.toBe('true')
    expect(compose.attributes('aria-disabled')).toBeUndefined()
    expect(userCenter.attributes('aria-label')).toBe('用户中心')
    await compose.trigger('click')
    await userCenter.trigger('click')
    expect(wrapper.emitted('compose-article')).toHaveLength(1)
    expect(wrapper.emitted('view-user-center')).toHaveLength(1)
    expect(wrapper.emitted('follow-toggle')).toBeUndefined()
    expect(wrapper.emitted('direct-message')).toBeUndefined()

    const disabledWrapper = mount(AuthorCompactBar, { global, props: { author, isSelf: true, composeDisabled: true } })
    const disabledCompose = disabledWrapper.get('[data-testid="author-compact-compose"]')
    expect(disabledCompose.attributes('disabled')).toBeDefined()
    expect(disabledCompose.attributes('aria-disabled')).toBe('true')
    await disabledCompose.trigger('click')
    expect(disabledWrapper.emitted('compose-article')).toBeUndefined()
  })

  it('renders localized en-US empty bio and self-author labels without Chinese fallbacks', async () => {
    const { useI18n } = await import('#imports')
    const i18n = useI18n()
    i18n.locale.value = 'en-US'
    try {
      const noBioAuthor = { ...author, bio: '' }
      const desktop = mount(AuthorProfileCard, { global, props: { author: noBioAuthor, isSelf: true } })
      expect(desktop.text()).toContain('This user has not filled in a bio yet')
      expect(desktop.get('[data-testid="author-profile-compose"]').text()).not.toMatch(/[\u4E00-\u9FFF]/)
      expect(desktop.get('[data-testid="author-profile-user-center"]').text()).not.toMatch(/[\u4E00-\u9FFF]/)

      const compact = mount(AuthorCompactBar, { global, props: { author: noBioAuthor, isSelf: true } })
      expect(compact.text()).toContain('This user has not filled in a bio yet')
      expect(compact.get('[data-testid="author-compact-compose"]').text()).not.toMatch(/[\u4E00-\u9FFF]/)
      expect(compact.get('[data-testid="author-compact-user-center"]').attributes('aria-label')).not.toMatch(/[\u4E00-\u9FFF]/)
    } finally {
      i18n.locale.value = 'zh-CN'
    }
  })

  it('switches episode layouts without losing the active episode or selection events', async () => {
    const wrapper = mount(VideoEpisodeList, { global, props: { episodes } })
    const toggle = wrapper.get('[data-testid="video-episode-view-toggle"]')
    expect(toggle.attributes('aria-label')).toBe('切换到网格模式')
    expect(wrapper.findAll('[data-testid="video-episode-item"]')).toHaveLength(2)
    await toggle.trigger('click')
    expect(toggle.attributes('aria-label')).toBe('切换到列表模式')
    expect(toggle.attributes('aria-pressed')).toBe('true')
    const grid = wrapper.findAll('[data-testid="video-episode-grid-item"]')
    expect(grid).toHaveLength(2)
    expect(grid[0]!.attributes('aria-current')).toBe('true')
    expect(grid[1]!.attributes('aria-label')).toContain(episodes[1]!.title)
    await grid[1]!.trigger('click')
    expect(wrapper.emitted('episode-select')).toEqual([[episodes[1]]])
    await toggle.trigger('click')
    expect(wrapper.findAll('[data-testid="video-episode-item"]')).toHaveLength(2)
    expect(wrapper.get('[data-testid="video-episode-item"]').attributes('aria-current')).toBe('true')
    // 选中分集复用纯 HTML 四柱动态音频波形组件，不渲染遗留内联 SVG
    const wave = wrapper.get('[data-testid="video-episode-playing-wave"]')
    expect(wave.findAll('i')).toHaveLength(4)
    expect(wrapper.get('[data-testid="video-episode-item"]').find('svg').exists()).toBe(false)
  })

  it('uses larger card affordances in the sidebar and comments', () => {
    const authorCard = mount(AuthorProfileCard, { global, props: { author } })
    const episodes = mount(VideoEpisodeList, {
      global,
      props: {
        episodes: [{ id: 'ep-1', title: '头的画法', duration: '12:45', active: true }]
      }
    })
    const recommendations = mount(ContentRecommendationList, {
      global,
      props: {
        items: [{ id: 'rec-1', type: 'VIDEO', title: '推荐视频', author: '用户', views: '135', duration: '03:30', coverUrl: '/cover.svg' }]
      }
    })
    const comments = mount(CommentPanel, {
      global,
      props: {
        comments: [{ id: 'comment-1', userId: 'user-1', author: '用户', avatarUrl: '/avatar.svg', content: '内容', postedAt: '今天', isLiked: false, likes: 0 }]
      }
    })

    expect(authorCard.get('[data-testid="author-profile-card"]').classes()).toContain('rounded-[var(--md-sys-shape-extra-large)]')
    expect(authorCard.get('[data-testid="author-cover-image"]').classes()).toContain('h-full')
    expect(authorCard.get('[data-testid="author-avatar-image"]').classes()).toContain('size-24')
    expect(episodes.get('[data-testid="video-episode-list"]').classes()).toEqual(expect.arrayContaining(['rounded-[var(--md-sys-shape-extra-large)]', 'p-5']))
    expect(episodes.get('[data-testid="video-episode-item"]').classes()).toEqual(expect.arrayContaining(['py-2.5', 'text-sm']))
    expect(recommendations.get('[data-testid="content-recommendation-list"]').classes()).toEqual(expect.arrayContaining(['rounded-[var(--md-sys-shape-extra-large)]', 'p-5', 'xl:sticky', 'xl:top-0']))
    expect(recommendations.get('[data-testid="recommendation-cover-image"]').classes()).toContain('object-cover')
    expect(comments.get('[data-testid="comment-panel"]').classes()).toEqual(expect.arrayContaining(['rounded-[var(--md-sys-shape-extra-large)]', 'p-6']))
    expect(comments.get('[data-testid="comment-avatar-image"]').classes()).toContain('size-11')
  })
})

describe('comment creation policy', () => {
  it('shows an explicit closed status and keeps creation controls unavailable', async () => {
    const onSubmitComment = vi.fn(async () => ({ ok: true as const }))
    const wrapper = mount(CommentPanel, {
      global,
      props: {
        comments: [{ id: 'comment-1', userId: 'user-1', author: '用户', avatarUrl: '', content: '内容', postedAt: '今天', isLiked: false, likes: 0 }],
        allowCreation: false,
        onSubmitComment
      }
    })

    expect(wrapper.get('[data-testid="comment-closed-status"]').attributes('role')).toBe('status')
    expect(wrapper.get('[data-testid="comment-input"]').attributes('readonly')).toBeDefined()
    expect(wrapper.get('[data-testid="comment-submit"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="comment-reply-button"]').exists()).toBe(false)

    await wrapper.get('[data-testid="comment-input"]').trigger('click')
    expect(onSubmitComment).not.toHaveBeenCalled()
  })
})

describe('video detail avatar normalization', () => {
  it('upgrades trusted QQ comment avatars and rejects generic HTTP avatars', () => {
    const trusted = mount(CommentPanel, {
      global,
      props: {
        comments: [{ id: 'comment-1', userId: 'user-1', author: '用户', avatarUrl: 'http://q4.qlogo.cn/g?b=qq&nk=1&s=100', content: '内容', postedAt: '今天', isLiked: false, likes: 0 }]
      }
    })
    expect(trusted.get('[data-testid="comment-avatar-image"]').attributes('src'))
      .toBe('https://q4.qlogo.cn/g?b=qq&nk=1&s=100')

    const rejected = mount(CommentPanel, {
      global,
      props: {
        comments: [{ id: 'comment-2', userId: 'user-2', author: '用户', avatarUrl: 'http://images.example.com/a.png', content: '内容', postedAt: '今天', isLiked: false, likes: 0 }]
      }
    })
    expect(rejected.find('[data-testid="comment-avatar-image"]').exists()).toBe(false)
    expect(rejected.get('[data-testid="comment-avatar-fallback"]')).toBeTruthy()
  })
})

describe('video detail media fallbacks', () => {
  it('shows subtle placeholders when main poster and author images are missing', () => {
    const player = mount(VideoPlayerPanel, {
      global,
      props: {
        player: {
          provider: 'artplayer',
          sourceUrl: '/demo.mp4',
          posterUrl: '',
          duration: '05:24',
          danmakuCount: 1,
          subtitles: []
        }
      }
    })
    const author = mount(AuthorProfileCard, {
      global,
      props: {
        author: {
          id: 'exist',
          nickname: 'Exist',
          level: 1,
          bio: '该用户还没有填写简介~',
          coverUrl: '',
          avatarUrl: '',
          followed: false,
          stats: [{ label: '粉丝', value: '2.8k' }]
        }
      }
    })

    expect(player.find('[data-testid="video-player-poster"]').exists()).toBe(false)
    // 播放器接管 poster 缺失场景：artplayer rewrite 之后不再渲染独立的 poster fallback，
    // 而是显示 video-player-skeleton（动效灰底），效果上等同——这里只断言原 poster 不在场即可。
    expect(player.find('[data-testid="video-player-skeleton"]').exists()).toBe(true)
    expect(author.find('[data-testid="author-cover-image"]').exists()).toBe(false)
    expect(author.get('[data-testid="author-cover-fallback"]').classes()).toEqual(
      expect.arrayContaining(['bg-slate-100', 'dark:bg-slate-900'])
    )
    expect(author.find('[data-testid="author-avatar-image"]').exists()).toBe(false)
    // 头像 fallback 在 cover 渐变带之上，沿用 ring + bg-white 的"圆头像"语义，不再是灰底；
    // 断言改成校验它存在且带了 ring，避免与封面 fallback 的灰底混淆。
    expect(author.get('[data-testid="author-avatar-fallback"]').classes()).toEqual(
      expect.arrayContaining(['rounded-full', 'bg-white'])
    )
  })

  it('builds encoded internal routes from the trusted recommendation type and id', () => {
    const recommendations = mount(ContentRecommendationList, {
      global: {
        stubs: {
          ...global.stubs,
          NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
        }
      },
      props: {
        items: [
          { id: 'video / item', type: 'VIDEO', title: '推荐视频', coverUrl: '', author: '用户', duration: '', views: '12' },
          { id: 'music / item', type: 'MUSIC', title: '推荐音乐', coverUrl: '', author: '音乐人', duration: '', views: '9' }
        ]
      }
    })

    expect(recommendations.findAll('a').map(link => link.attributes('href'))).toEqual([
      '/video/video%20%2F%20item',
      '/music/music%20%2F%20item'
    ])
    const covers = recommendations.findAll('[data-testid="recommendation-cover"]')
    expect(covers).toHaveLength(2)
    expect(covers.every(cover => cover.classes().includes('aspect-video'))).toBe(true)
    expect(covers.every(cover => !cover.classes().includes('aspect-square'))).toBe(true)
    expect(recommendations.findAll('[data-testid="content-recommendation-card"]')
      .every(card => card.classes().includes('flex'))).toBe(true)
    expect(recommendations.findAll('h3').every(title => title.classes().includes('line-clamp-2'))).toBe(true)
  })

  it('covers the whole recommendation card with the link, and drops it when the route is unknown', () => {
    // 这张卡曾经整张点不动：`:is="href ? 'NuxtLink' : 'article'"` 传的是名字字符串，
    // 本应用没有全局注册组件，解析不到就渲染成没有 href 的 <NuxtLink> 元素
    const recommendations = mount(ContentRecommendationList, {
      global: {
        stubs: {
          ...global.stubs,
          NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
        }
      },
      props: {
        items: [
          { id: '1', type: 'VIDEO', title: '推荐视频', coverUrl: '', author: '用户', duration: '', views: '1' },
          // 故意越过类型契约：接口真发来个没见过的 type 时，这条防御分支才是唯一拦得住的
          { id: '2', type: 'NOT_A_REAL_TYPE', title: '解析不出路由', coverUrl: '', author: '', duration: '', views: '' } as unknown as ContentRecommendationItem
        ]
      }
    })

    const cards = recommendations.findAll('[data-testid="content-recommendation-card"]')
    expect(cards).toHaveLength(2)
    // 覆盖式链接要铺满，卡片自身得是定位上下文，否则锚点会跑到别处去
    expect(cards[0]?.classes()).toContain('relative')
    const link = recommendations.get('[data-testid="recommendation-link"]')
    expect(link.classes()).toEqual(expect.arrayContaining(['absolute', 'inset-0']))
    expect(link.attributes('href')).toBe('/video/1')
    // 链接本身没有文字，可读名称只能靠 aria-label
    expect(link.attributes('aria-label')).toBe('推荐视频')
    // 没有可跳的地方就不要锚点，别留一个点不动的 <a>
    expect(recommendations.findAll('[data-testid="recommendation-link"]')).toHaveLength(1)
  })

  it('keeps horizontal recommendations in the same left-image layout', () => {
    const recommendations = mount(ContentRecommendationList, {
      global,
      props: {
        layout: 'horizontal',
        items: [{ id: 'music-1', type: 'MUSIC', title: '推荐音乐', coverUrl: '/music.jpg', author: '发布者', avatarUrl: '/publisher.png', duration: '03:30', views: '9' }]
      }
    })
    const card = recommendations.get('[data-testid="content-recommendation-card"]')
    expect(card.classes()).toEqual(expect.arrayContaining(['flex', 'w-[17rem]', 'shrink-0', 'sm:w-[20rem]']))
    expect(recommendations.get('[data-testid="recommendation-cover"]').classes()).toEqual(expect.arrayContaining(['aspect-video', 'w-24', 'sm:w-28']))
    expect(recommendations.get('h3').classes()).toContain('line-clamp-2')
    expect(recommendations.get('[data-testid="recommendation-author"]').text()).toBe('发布者')
    expect(recommendations.get('[data-testid="recommendation-avatar"]').attributes('src')).toBe('/publisher.png')
  })

  it('keeps recommendation avatar failures independent from the cover', async () => {
    const item = { id: '1', type: 'VIDEO' as const, title: 'Video', coverUrl: '/cover.jpg', author: 'Publisher', avatarUrl: '/publisher.png', duration: '', views: '12' }
    const recommendations = mount(ContentRecommendationList, { global, props: { items: [item] } })
    await recommendations.get('[data-testid="recommendation-avatar"]').trigger('error')
    expect(recommendations.get('[data-testid="recommendation-avatar-fallback"]').attributes('aria-label')).toBe('Publisher')
    expect(recommendations.get('[data-testid="recommendation-cover-image"]').attributes('src')).toBe('/cover.jpg')
    await recommendations.setProps({ items: [{ ...item, avatarUrl: '/updated-publisher.png' }] })
    expect(recommendations.get('[data-testid="recommendation-avatar"]').attributes('src')).toBe('/updated-publisher.png')
    await recommendations.setProps({ items: [{ ...item, avatarUrl: 'javascript:alert(1)' }] })
    expect(recommendations.find('[data-testid="recommendation-avatar"]').exists()).toBe(false)
  })

  it('shows subtle placeholders when recommendation and comment images are missing', () => {
    const recommendations = mount(ContentRecommendationList, {
      global,
      props: {
        items: [{ id: 'rec-1', type: 'VIDEO', title: '推荐视频', author: '用户', views: '135', duration: '03:30', coverUrl: '' }]
      }
    })
    const comments = mount(CommentPanel, {
      global,
      props: {
        comments: [{ id: 'comment-1', userId: '', author: '用户', avatarUrl: '', content: '内容', postedAt: '今天', isLiked: false, likes: 0 }]
      }
    })

    expect(recommendations.find('[data-testid="recommendation-cover-image"]').exists()).toBe(false)
    const recommendationFallback = recommendations.get('[data-testid="recommendation-cover-fallback"]')
    expect(recommendationFallback.classes()).not.toContain('bg-slate-100')
    expect(recommendationFallback.find('[name="i-lucide-image-off"]').exists()).toBe(true)
    expect(comments.find('[data-testid="comment-avatar-image"]').exists()).toBe(false)
    expect(comments.get('[data-testid="comment-avatar-fallback"]').classes()).toContain('bg-slate-100')
  })
})
describe('comment deep links', () => {
  it('scrolls to and highlights a targeted reply', async () => {
    const scrollIntoView = vi.fn()
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView')
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView
    })

    try {
      const wrapper = mount(CommentPanel, {
        attachTo: document.body,
        global,
        props: {
          comments: [{
            id: 'comment-1',
            userId: 'user-1',
            author: '用户',
            avatarUrl: '',
            content: '根评论',
            postedAt: '今天',
            isLiked: false, likes: 0,
            children: [{
              id: 'comment-2',
              userId: 'user-2',
              author: '回复者',
              avatarUrl: '',
              content: '目标回复',
              postedAt: '今天',
              isLiked: false, likes: 0
            }]
          }],
          targetCommentId: 'comment-2'
        }
      })
      await flushPromises()

      const target = wrapper.get('[data-comment-id="comment-2"]')
      expect(target.attributes('id')).toBe('comment-comment-2')
      expect(target.classes()).toContain('comment-target-highlight')
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' })
      wrapper.unmount()
    } finally {
      if (original) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', original)
      else delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView
    }
  })

  it('requests subsequent pages while the targeted comment is not loaded', async () => {
    const wrapper = mount(CommentPanel, {
      global,
      props: {
        comments: [{
          id: 'comment-1',
          userId: 'user-1',
          author: '用户',
          avatarUrl: '',
          content: '当前页评论',
          postedAt: '今天',
          isLiked: false, likes: 0
        }],
        targetCommentId: 'comment-99',
        hasMore: true
      }
    })
    await flushPromises()

    const requestCount = wrapper.emitted('load-more')?.length ?? 0
    expect(requestCount).toBeGreaterThan(0)

    await wrapper.setProps({ loadingMore: true })
    await wrapper.setProps({ loadingMore: false })
    await flushPromises()
    expect(wrapper.emitted('load-more')?.length).toBe(requestCount)
  })
})

describe('autoplay toggle, player ended/seek, and danmaku shield/display settings', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('persists the autoplay next toggle in VideoEpisodeList', async () => {
    const wrapper = mount(VideoEpisodeList, { global, props: { episodes } })
    const toggle = wrapper.get('[data-testid="video-episode-autoplay-toggle"]')
    expect(toggle.attributes('aria-checked')).toBe('false')

    await toggle.trigger('click')
    expect(toggle.attributes('aria-checked')).toBe('true')
    expect(wrapper.emitted('update:autoplay-next')).toEqual([[true]])
    expect(window.localStorage.getItem('euframe_video_autoplay_next_v1')).toBe('true')

    const remounted = mount(VideoEpisodeList, { global, props: { episodes } })
    expect(remounted.get('[data-testid="video-episode-autoplay-toggle"]').attributes('aria-checked')).toBe('true')
  })

  it('emits ended on video:ended in normal mode and skips it in preview mode', async () => {
    const normal = mount(VideoPlayerPanel, { global, props: { player } })
    await flushPromises()
    const normalArt = (globalThis as Record<string, unknown>).__lastMockArtplayer as { emit?: (event: string) => void }
    normalArt.emit!('video:ended')
    expect(normal.emitted('ended')).toHaveLength(1)

    const preview = mount(VideoPlayerPanel, { global, props: { player, preview: true } })
    await flushPromises()
    const previewArt = (globalThis as Record<string, unknown>).__lastMockArtplayer as { emit?: (event: string) => void }
    previewArt.emit!('video:ended')
    expect(preview.emitted('ended')).toBeUndefined()
  })

  it('exposes seek(seconds) to jump playback position and emit time-change', async () => {
    const wrapper = mount(VideoPlayerPanel, { global, props: { player } })
    await flushPromises()
    const art = (globalThis as Record<string, unknown>).__lastMockArtplayer as { currentTime?: number }
    const exposed = wrapper.vm as unknown as { seek?: (seconds: number) => void }

    exposed.seek!(42.7)
    expect(art.currentTime).toBe(42.7)
    expect(wrapper.emitted('time-change')).toContainEqual([42])
  })

  it('applies shield filters and display settings to historical and live danmaku and persists them', async () => {
    const historical = [
      { text: '正常弹幕', time: 5, color: '#FFFFFF', mode: 0 as const },
      { text: '剧透预警', time: 10, color: '#FFFFFF', mode: 0 as const },
      { text: '顶部弹幕', time: 15, color: '#FFFFFF', mode: 1 as const },
      { text: '233333', time: 20, color: '#FFFFFF', mode: 0 as const }
    ]
    const wrapper = mount(VideoPlayerPanel, { global, props: { player, danmaku: historical } })
    await flushPromises()

    const plugin = (globalThis as Record<string, unknown>).__lastDanmukuPlugin as {
      emit: ReturnType<typeof vi.fn>
      load: ReturnType<typeof vi.fn>
      config: ReturnType<typeof vi.fn>
    }
    const exposed = wrapper.vm as unknown as {
      injectRemoteDanmaku: (payload: { text: string, color?: string, mode?: 0 | 1 | 2, time?: number }) => void
    }

    await wrapper.get('[data-testid="danmaku-settings-toggle"]').trigger('click')
    expect(wrapper.find('[data-testid="danmaku-settings-panel"]').exists()).toBe(true)

    // Disable top mode (mode 1)
    await wrapper.get('[data-testid="danmaku-shield-mode-1"]').trigger('click')
    await flushPromises()

    // Add blocked keyword
    await wrapper.get<HTMLInputElement>('[data-testid="danmaku-keyword-input"]').setValue('剧透')
    await wrapper.get('[data-testid="danmaku-keyword-add"]').trigger('click')
    await flushPromises()

    // Reject unsafe ReDoS regex and invalid syntax with inline error
    await wrapper.get<HTMLInputElement>('[data-testid="danmaku-regex-input"]').setValue('(a+)+')
    await wrapper.get('[data-testid="danmaku-regex-add"]').trigger('click')
    expect(wrapper.find('[data-testid="danmaku-regex-error"]').exists()).toBe(true)

    await wrapper.get<HTMLInputElement>('[data-testid="danmaku-regex-input"]').setValue('^\\d{4,}$')
    await wrapper.get('[data-testid="danmaku-regex-add"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="danmaku-regex-error"]').exists()).toBe(false)

    // Tune display settings
    await wrapper.get<HTMLInputElement>('[data-testid="danmaku-opacity-slider"]').setValue('0.7')
    await wrapper.get('[data-testid="danmaku-area-50"]').trigger('click')
    await flushPromises()

    expect(plugin.config).toHaveBeenCalledWith(expect.objectContaining({
      opacity: 0.7,
      margin: [10, '50%'],
      modes: [0, 2]
    }))
    // Historical reload only keeps the allowed item
    expect(plugin.load).toHaveBeenLastCalledWith([
      { text: '正常弹幕', time: 5, color: '#FFFFFF', mode: 0 }
    ])

    // Live WebSocket danmaku matching keyword, disabled mode, or regex are blocked before emit
    exposed.injectRemoteDanmaku({ text: '前方剧透', mode: 0 })
    exposed.injectRemoteDanmaku({ text: '顶部实时', mode: 1 })
    exposed.injectRemoteDanmaku({ text: '666666', mode: 0 })
    expect(plugin.emit).not.toHaveBeenCalled()

    exposed.injectRemoteDanmaku({ text: '允许的实时弹幕', mode: 0 })
    expect(plugin.emit).toHaveBeenCalledTimes(1)

    // Preferences persisted in localStorage
    const saved = JSON.parse(window.localStorage.getItem('euframe_danmaku_preferences_v1') || '{}')
    expect(saved.shield?.allowTop).toBe(false)
    expect(saved.shield?.keywords).toContain('剧透')
    expect(saved.shield?.regexes).toContain('^\\d{4,}$')
    expect(saved.display?.opacity).toBe(0.7)
    expect(saved.display?.displayArea).toBe(50)
  })

  it('manages initial focus, Escape dismissal, and guarded focus restoration for danmaku settings and style popovers', async () => {
    const wrapper = mount(VideoPlayerPanel, {
      global: { stubs: { ...global.stubs, Transition: true } },
      props: { player, canSendDanmaku: true },
      attachTo: document.body
    })
    try {
      await flushPromises()

      const settingsToggle = wrapper.get<HTMLButtonElement>('[data-testid="danmaku-settings-toggle"]')
      settingsToggle.element.focus()
      await settingsToggle.trigger('click')
      await flushPromises()

      const settingsPanel = wrapper.get<HTMLElement>('[data-testid="danmaku-settings-panel"]')
      expect(settingsPanel.element.contains(document.activeElement)).toBe(true)

      const settingsEsc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      settingsPanel.element.dispatchEvent(settingsEsc)
      await flushPromises()
      expect(settingsEsc.defaultPrevented).toBe(true)
      expect(wrapper.find('[data-testid="danmaku-settings-panel"]').exists()).toBe(false)
      expect(document.activeElement).toBe(settingsToggle.element)

      const styleToggle = wrapper.get<HTMLButtonElement>('[data-testid="danmaku-style-toggle"]')
      styleToggle.element.focus()
      await styleToggle.trigger('click')
      await flushPromises()

      const stylePanel = wrapper.get<HTMLElement>('[data-testid="danmaku-style-panel"]')
      expect(stylePanel.element.contains(document.activeElement)).toBe(true)

      const styleEsc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      stylePanel.element.dispatchEvent(styleEsc)
      await flushPromises()
      expect(styleEsc.defaultPrevented).toBe(true)
      expect(wrapper.find('[data-testid="danmaku-style-panel"]').exists()).toBe(false)
      expect(document.activeElement).toBe(styleToggle.element)

      // Intentional focus transfer to danmaku-input closes danmaku-style-panel without stealing focus back.
      await styleToggle.trigger('click')
      await flushPromises()
      expect(wrapper.find('[data-testid="danmaku-style-panel"]').exists()).toBe(true)

      const danmakuInput = wrapper.get<HTMLInputElement>('[data-testid="danmaku-input"]')
      danmakuInput.element.focus()
      await danmakuInput.trigger('focus')
      await flushPromises()

      expect(wrapper.find('[data-testid="danmaku-style-panel"]').exists()).toBe(false)
      expect(document.activeElement).toBe(danmakuInput.element)
    } finally {
      wrapper.unmount()
    }
  })

  it('exposes a non-empty aria-label on danmaku-style-panel dialog when opened', async () => {
    const wrapper = mount(VideoPlayerPanel, {
      global: { stubs: { ...global.stubs, Transition: true } },
      props: { player, canSendDanmaku: true }
    })
    await flushPromises()

    await wrapper.get('[data-testid="danmaku-style-toggle"]').trigger('click')
    await flushPromises()

    const stylePanel = wrapper.get('[data-testid="danmaku-style-panel"]')
    expect(stylePanel.attributes('role')).toBe('dialog')
    const ariaLabel = stylePanel.attributes('aria-label')
    expect(ariaLabel).toBeTruthy()
    expect(ariaLabel?.trim().length).toBeGreaterThan(0)
  })
})
