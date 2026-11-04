import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { DANMAKU_MAX_LENGTH, escapeDanmakuForRender, sanitizeDanmaku } from '../../utils/sanitizeDanmaku'
import { escapeHtml } from '../../utils/html-escape'
import { loadSubtitleBlobUrl } from '../../utils/media-file'
import type { VideoDanmakuDTO, VideoPlayerSubtitle } from '../../features/content/model/video-detail'
import type {
  ArtplayerInstance,
  ArtplayerSubtitleOption,
  DanmukuPluginInstance,
  VideoPlayerPanelEmit,
  VideoPlayerPanelProps
} from './video-player-types'

export type { VideoPlayerPanelEmit, VideoPlayerPanelProps } from './video-player-types'

export function useVideoPlayerPanel(
  props: Readonly<Required<VideoPlayerPanelProps>>,
  emit: VideoPlayerPanelEmit
) {
  const { t } = useI18n()

  const artplayerHost = ref<HTMLDivElement | null>(null)
  const playerReady = ref(false)
  const draft = ref('')

  const danmakuVisible = ref(true)

  const danmakuMode = ref<0 | 1 | 2>(0)
  const danmakuColor = ref<string>('#FFFFFF')
  const stylePanelOpen = ref(false)
  const styleAnchorRef = ref<HTMLElement | null>(null)

  interface DanmakuModeOption { value: 0 | 1 | 2; label: string; icon: string }
  const DANMAKU_MODES = computed<DanmakuModeOption[]>(() => [
    { value: 0, label: t('video.detail.modes.scroll'), icon: 'i-lucide-arrow-right-left' },
    { value: 1, label: t('video.detail.modes.top'), icon: 'i-lucide-align-vertical-justify-start' },
    { value: 2, label: t('video.detail.modes.bottom'), icon: 'i-lucide-align-vertical-justify-end' }
  ])

  const DANMAKU_COLORS: string[] = [
    '#FFFFFF', '#FE0302', '#FF7204', '#FFAA02', '#FFD302', '#FFFF00', '#A0EE00',
    '#00CD00', '#019899', '#4266BE', '#13ABEC', '#8B00FF', '#FF1493', '#000000'
  ]

  function setDanmakuMode(value: 0 | 1 | 2) {
    danmakuMode.value = value
  }

  function setDanmakuColor(value: string) {
    danmakuColor.value = value
  }

  function toggleStylePanel() {
    stylePanelOpen.value = !stylePanelOpen.value
  }

  function closeStylePanel() {
    stylePanelOpen.value = false
  }

  function handleDocumentClickForStylePanel(event: MouseEvent) {
    if (!stylePanelOpen.value) return
    const anchor = styleAnchorRef.value
    if (!anchor) return
    const target = event.target as Node | null
    if (target && anchor.contains(target)) return
    closeStylePanel()
  }

  let instance: ArtplayerInstance | null = null
  let disposed = false

  const SUBTITLE_SETTING = 'subtitle'

  /** 字幕文件是作者上传的：escape 让里面的标签按原文显示，不会被当成页面结构 */
  function subtitleOption(subtitle: VideoPlayerSubtitle, url: string): ArtplayerSubtitleOption {
    return { url, type: subtitle.type, encoding: 'utf-8', escape: true }
  }

  /** 播放器拿到的是本页取下来的字幕（见 loadSubtitleBlobUrl）：每条只取一次，卸载时释放；取失败的下次选到再取 */
  const subtitleSources = new Map<string, Promise<string>>()

  function subtitleSource(subtitle: VideoPlayerSubtitle): Promise<string> {
    let source = subtitleSources.get(subtitle.url)
    if (!source) {
      source = loadSubtitleBlobUrl(subtitle.url)
      source.catch(() => subtitleSources.delete(subtitle.url))
      subtitleSources.set(subtitle.url, source)
    }
    return source
  }

  function releaseSubtitleSources() {
    for (const source of subtitleSources.values()) void source.then(url => URL.revokeObjectURL(url), () => undefined)
    subtitleSources.clear()
  }

  function warnSubtitle(err: unknown) {
    if (typeof console !== 'undefined') console.warn('[VideoPlayerPanel] 字幕加载失败：', err)
  }

  /** 设置里的「字幕」：可以关掉，也可以在这一集的几条字幕之间切换。名称按 HTML 显示，先转义 */
  function subtitleSetting(subtitles: VideoPlayerSubtitle[]): Record<string, unknown> {
    const labels = subtitles.map(subtitle => escapeHtml(subtitle.label))
    return {
      name: SUBTITLE_SETTING,
      html: t('video.detail.subtitles.label'),
      tooltip: labels[0],
      width: 240,
      selector: [
        { html: t('video.detail.subtitles.off'), subtitleIndex: -1 },
        ...labels.map((label, index) => ({ html: label, subtitleIndex: index, default: index === 0 }))
      ],
      onSelect: (item: { html: string, subtitleIndex: number }) => {
        const chosen = subtitles[item.subtitleIndex]
        const subtitle = instance?.subtitle
        if (subtitle) {
          subtitle.show = Boolean(chosen)
          if (chosen) {
            void subtitleSource(chosen)
              .then(url => subtitle.switch(url, { ...subtitleOption(chosen, url), name: labels[item.subtitleIndex] }))
              .catch(warnSubtitle)
          }
        }
        return item.html
      }
    }
  }

  /** 换了一集：挂上这一集的字幕；这一集没有字幕就收起字幕和设置项 */
  async function applySubtitles(subtitles: VideoPlayerSubtitle[]) {
    const art = instance
    if (!art?.subtitle || !art.setting) return
    const first = subtitles[0]
    if (!first) {
      art.subtitle.show = false
      if (art.setting.find(SUBTITLE_SETTING)) art.setting.remove(SUBTITLE_SETTING)
      return
    }
    art.setting.update(subtitleSetting(subtitles))
    const subtitle = art.subtitle
    subtitle.show = true
    await subtitleSource(first).then(url => subtitle.switch(url, subtitleOption(first, url))).catch(warnSubtitle)
  }

  function exitArtplayerFullscreen() {
    if (!instance) return
    try {
      if (instance.fullscreen) instance.fullscreen = false
    } catch (_e) {
      // Fullscreen state is best-effort across browser and Artplayer versions.
    }
    try {
      if (instance.fullscreenWeb) instance.fullscreenWeb = false
    } catch (_e) {
      // Fullscreen state is best-effort across browser and Artplayer versions.
    }
  }

  /**
   * 全屏发射器所在的元素是 artplayer 播放器元素（`.art-video-player`）。
   *
   * 不查外层容器：网页全屏时 artplayer 会把播放器元素挪到 body 里（5.x 默认 FULLSCREEN_WEB_IN_BODY），
   * 从容器里查不到它。取不到就返回 null（测试桩件里没有这个元素），下面各处都按「没有就跳过」处理。
   */
  function playerElement(): HTMLElement | null {
    try {
      return instance?.template?.$player ?? null
    } catch (_e) {
      return null
    }
  }

  function emitterInputs(root: HTMLElement): HTMLInputElement[] {
    return [...root.querySelectorAll<HTMLInputElement>('.apd-emitter input')]
  }

  /**
   * 游客的发射器置灰：标记打在播放器元素上（样式见 VideoPlayerPanel.vue），输入框在这里置为只读并换提示文案。
   *
   * 之所以不靠元素的 `disabled`：插件点发送、按回车都只是调它自己的 emit()，读输入框的值——
   * 空值它自己就返回了；`disabled` 只会连带把焦点和鼠标事件一起关掉，反而挡掉上面那两个拦截。
   */
  function applyEmitterGuestState() {
    const player = playerElement()
    if (!player) return
    if (props.canSendDanmaku) player.removeAttribute('data-guest')
    else player.setAttribute('data-guest', 'true')
    emitterInputs(player).forEach((input) => {
      if (!danmakuVisible.value) {
        input.setAttribute('readonly', 'readonly')
        input.value = ''
        input.placeholder = t('video.detail.danmakuPlaceholderOff')
      } else if (props.canSendDanmaku) {
        input.removeAttribute('readonly')
        input.placeholder = t('video.detail.danmakuPlaceholder')
      } else {
        input.setAttribute('readonly', 'readonly')
        input.value = ''
        input.placeholder = t('video.detail.sendGuestNotice')
      }
    })
  }

  /**
   * 游客在全屏发射器里点「发送」或按回车：插件先把插件自己的监听器挂上、再挂我们的，
   * 所以要在捕获阶段把它挡下来，否则它会照常处理。输入框是只读的，这里面也不会有文字，
   * 不拦的话游客只会看到一个没有任何反应的按钮。
   */
  function handleGuestLoginGate(trigger: Event): boolean {
    if (props.canSendDanmaku || !instance) return false
    trigger.preventDefault()
    trigger.stopImmediatePropagation()
    exitArtplayerFullscreen()
    emit('request-auth', 'login')
    return true
  }

  /** 事件目标是否落在播放器的全屏发射器里 */
  function insideEmitter(target: EventTarget | null, selector: string): boolean {
    const player = playerElement()
    if (!player || !(target instanceof Element)) return false
    const hit = target.closest(selector)
    return Boolean(hit && player.contains(hit))
  }

  function handleEmitterClick(event: MouseEvent) {
    if (insideEmitter(event.target, '.apd-send')) handleGuestLoginGate(event)
  }

  function handleEmitterKeydown(event: KeyboardEvent) {
    if (event.key !== 'Enter') return
    if (insideEmitter(event.target, '.apd-input')) handleGuestLoginGate(event)
  }

  async function bootstrapArtplayer() {
    if (typeof window === 'undefined') return
    if (!props.player.sourceUrl) return
    try {
      const firstSubtitle = props.player.subtitles[0]
      const [{ default: Artplayer }, danmakuModule, firstSubtitleUrl] = await Promise.all([
        import('artplayer'),
        // 预览不带弹幕，插件也不必下载
        props.preview ? null : import('artplayer-plugin-danmuku'),
        // 字幕与播放器一起取；取不到就先不挂，设置里选它时再取
        firstSubtitle ? subtitleSource(firstSubtitle).catch((err: unknown) => { warnSubtitle(err); return null }) : null
      ])
      if (disposed || !artplayerHost.value) return

      const artOptions: Record<string, unknown> = {
        container: artplayerHost.value,
        url: props.player.sourceUrl,
        volume: 0.6,
        autoplay: false,

        pip: true,                    // 画中画
        autoSize: false,              // 不自动调整视频尺寸（我们用 aspect-video 容器控制）
        autoMini: !props.preview,     // 离开视口时自动迷你播放；审核台里浮窗会挡住审核面板
        screenshot: true,             // 截图按钮
        setting: true,                // 设置面板
        flip: true,                   // 镜像翻转
        playbackRate: true,           // 倍速播放
        aspectRatio: true,            // 画面比例切换
        fullscreen: true,             // 真全屏
        fullscreenWeb: true,          // 网页全屏
        miniProgressBar: true,        // 迷你进度条（控制栏隐藏后底部细线）
        mutex: true,                  // 互斥：同页面只有一个播放器播放
        backdrop: true,               // 控制栏背景遮罩
        playsInline: true,            // iOS 内联播放
        autoPlayback: !props.preview, // 记忆上次播放位置；审核每次从头看
        airplay: true,                // AirPlay 投屏
        hotkey: true,                 // 键盘快捷键（空格暂停、方向键快进快退、音量调节等）
        subtitleOffset: true,         // 字幕时间偏移微调（设置面板中出现）

        lock: true,                   // 锁定按钮：防止误触
        gesture: true,                // 滑动手势：左右快进快退、上下音量/亮度
        fastForward: true,            // 长按快进（抖音/B站同款）
        autoOrientation: true,        // 全屏时自动横屏

        theme: '#3b82f6',
        lang: navigator.language?.toLowerCase().startsWith('zh') ? 'zh-cn' : 'en',
        // 带 cookie 的跨源请求：旧站上传的片源会跳到媒体网关，网关只认本浏览器的会话 cookie（anonymous 不带）
        moreVideoAttr: { crossOrigin: 'use-credentials', preload: 'metadata' },

        contextmenu: [
          // 不提供「复制视频地址」：片源地址只给本页播放用，复制出去也打不开
          { html: t('video.detail.menu.videoStats'), click: (art: unknown) => { try { const a = art as Record<string, Record<string, boolean>>; if (a?.info) a.info.show = true } catch (_e) { /* noop */ } } }
        ],

        plugins: danmakuModule ? [
          danmakuModule.default({
            danmuku: mapDanmakuForPlugin(props.danmaku),
            speed: 5,
            opacity: 1,
            fontSize: 22,
            synchronousPlayback: true,
            antiOverlap: true,          // 防重叠：弹幕不会互相遮挡
            heatmap: props.danmaku.length > 0,
            lockTime: 5,                // 发送冷却 5 秒，防止刷屏
            maxLength: DANMAKU_MAX_LENGTH,             // 单条弹幕最长 100 字
            theme: 'dark',              // 全屏发射器暗色主题
            emitter: false,
            beforeEmit(danmu) {
              const text = sanitizeDanmaku(danmu?.text)
              if (!danmakuVisible.value) return false
              if (!props.canSendDanmaku) {
                if (text) {
                  exitArtplayerFullscreen()
                  emit('request-auth', 'login')
                }
                return false
              }
              if (text) {
                const color = typeof danmu?.color === 'string' && danmu.color ? danmu.color : '#FFFFFF'
                const mode = clampDanmakuMode(typeof danmu?.mode === 'number' ? danmu.mode : 0)
                danmu.text = escapeDanmakuForRender(text)
                emit('danmaku-send', { text, color, mode })
              }
              return true
            }
          })
        ] : []
      }
      if (props.player.posterUrl) {
        artOptions.poster = props.player.posterUrl
      }
      if (firstSubtitle) {
        if (firstSubtitleUrl) artOptions.subtitle = subtitleOption(firstSubtitle, firstSubtitleUrl)
        artOptions.settings = [subtitleSetting(props.player.subtitles)]
      }
      // Artplayer 的构造签名带大量可选项与自有实例类型，本地只声明用到的 ArtplayerInstance；
      // 这是动态 import 的第三方播放器边界，其余代码只依赖本地契约。
      // eslint-disable-next-line no-restricted-syntax -- 第三方播放器类型边界，见上
      instance = new (Artplayer as unknown as new (opts: Record<string, unknown>) => ArtplayerInstance)(artOptions)

      applyEmitterGuestState()
      let lastSecond = -1
      instance.on?.('video:timeupdate', () => {
        const second = Math.floor(instance?.currentTime ?? 0)
        if (second === lastSecond) return
        lastSecond = second
        emit('time-change', second)
      })
      try {
        instance.on?.('ready', () => applyEmitterGuestState())
      } catch (_e) {
        // Older Artplayer versions may not expose the ready event.
      }

      try {
        instance.on?.('artplayerPluginDanmuku:show', () => {
          danmakuVisible.value = true
          applyEmitterGuestState()
        })
        instance.on?.('artplayerPluginDanmuku:hide', () => {
          danmakuVisible.value = false
          applyEmitterGuestState()
        })
      } catch (_e) {
        // Danmaku visibility events are optional in older plugin versions.
      }

      playerReady.value = true
    } catch (err) {
      if (typeof console !== 'undefined') {
        console.warn('[VideoPlayerPanel] 初始化 Artplayer 失败：', err)
      }
    }
  }

  function disposeArtplayer() {
    if (!instance) return
    try {
      instance.destroy?.(true)
    } catch (err) {
      if (typeof console !== 'undefined') {
        console.warn('[VideoPlayerPanel] 销毁 Artplayer 失败：', err)
      }
    } finally {
      instance = null
      playerReady.value = false
    }
  }

  function unbindGuestLoginGate() {
    if (typeof document === 'undefined') return
    document.removeEventListener('click', handleEmitterClick, true)
    document.removeEventListener('keydown', handleEmitterKeydown, true)
  }

  onMounted(() => {
    void bootstrapArtplayer()
    if (typeof document !== 'undefined') {
      document.addEventListener('click', handleDocumentClickForStylePanel)
      // 捕获阶段：要赶在插件自己的监听器之前（见 handleGuestLoginGate）
      document.addEventListener('click', handleEmitterClick, true)
      document.addEventListener('keydown', handleEmitterKeydown, true)
    }
  })

  onBeforeUnmount(() => {
    disposed = true
    disposeArtplayer()
    releaseSubtitleSources()
    unbindGuestLoginGate()
    if (typeof document !== 'undefined') {
      document.removeEventListener('click', handleDocumentClickForStylePanel)
    }
  })

  const subtitleKey = computed(() => props.player.subtitles.map(subtitle => subtitle.url).join('\n'))

  // 换集：同一个播放器里换片源、海报与字幕；换不了片源就重建（重建时一并带上）
  watch(() => [props.player.sourceUrl, subtitleKey.value] as const, async ([next], [prev]) => {
    if (!next) return
    if (next === prev) {
      await applySubtitles(props.player.subtitles)
      return
    }
    if (instance?.switchUrl) {
      try {
        await instance.switchUrl(next)
        if (props.player.posterUrl) instance.poster = props.player.posterUrl
        await applySubtitles(props.player.subtitles)
        return
      } catch (_e) {
        // Fall back to rebuilding the player below.
      }
    }
    disposeArtplayer()
    disposed = false
    await bootstrapArtplayer()
  })

  watch(() => props.canSendDanmaku, async () => {
    // 登录后 / 退出登录：标记与输入框都要跟着变
    await nextTick()
    applyEmitterGuestState()
  })

  watch(danmakuVisible, async () => {
    // 发射器长在播放器的控件栏里，等这次渲染落地再改它的输入框
    await nextTick()
    applyEmitterGuestState()
    if (!danmakuVisible.value) {
      closeStylePanel()
    }
  })

  function getDanmukuPlugin(): DanmukuPluginInstance | null {
    const plugins = instance?.plugins as Record<string, unknown> | undefined
    if (!plugins) return null
    const plugin = plugins.artplayerPluginDanmuku as DanmukuPluginInstance | undefined
    return plugin ?? null
  }

  function mapDanmakuForPlugin(danmaku: VideoDanmakuDTO[]) {
    return danmaku.map((item) => ({
      text: item.text,
      time: item.time,
      color: item.color,
      mode: item.mode
    }))
  }

  watch(() => props.danmaku, async (danmaku) => {
    const plugin = getDanmukuPlugin()
    if (!plugin?.load) return
    try {
      await plugin.load(mapDanmakuForPlugin(danmaku))
    } catch (err) {
      if (typeof console !== 'undefined') {
        console.warn('[VideoPlayerPanel] Reloading historical danmaku failed:', err)
      }
    }
  })

  function injectLocalDanmaku(text: string, color: string, mode: 0 | 1 | 2): void {
    const plugin = getDanmukuPlugin()
    if (!plugin?.emit) return
    try {
      plugin.emit({
        text,
        color,
        mode,
        time: typeof instance?.currentTime === 'number' ? instance.currentTime : undefined
      })
    } catch (err) {
      if (typeof console !== 'undefined') {
        console.warn('[VideoPlayerPanel] 本地注入弹幕失败：', err)
      }
    }
  }

  function submitDanmaku() {
    if (!props.canSendDanmaku) {
      exitArtplayerFullscreen()
      emit('request-auth', 'login')
      return
    }
    if (!danmakuVisible.value) return
    const text = sanitizeDanmaku(draft.value)
    if (!text) return
    const color = danmakuColor.value
    const mode = danmakuMode.value
    injectLocalDanmaku(escapeDanmakuForRender(text), color, mode)
    emit('danmaku-send', { text, color, mode })
    draft.value = ''
    stylePanelOpen.value = false
  }

  function requestAuth(mode: 'login' | 'register') {
    exitArtplayerFullscreen()
    emit('request-auth', mode)
  }

  function injectRemoteDanmaku(payload: { text: string; color?: string; mode?: 0 | 1 | 2; time?: number }): void {
    const plugin = getDanmukuPlugin()
    if (!plugin?.emit) return
    const text = (payload.text ?? '').toString()
    if (!text.trim()) return
    try {
      plugin.emit({
        text,
        color: payload.color || '#FFFFFF',
        mode: typeof payload.mode === 'number' ? clampDanmakuMode(payload.mode) : 0,
        time: typeof payload.time === 'number' && Number.isFinite(payload.time)
          ? payload.time
          : (typeof instance?.currentTime === 'number' ? instance.currentTime : undefined)
      })
    } catch (err) {
      if (typeof console !== 'undefined') {
        console.warn('[VideoPlayerPanel] 注入远端弹幕失败：', err)
      }
    }
  }

  function getCurrentTime(): number {
    return typeof instance?.currentTime === 'number' ? instance.currentTime : 0
  }

  function clampDanmakuMode(value: number): 0 | 1 | 2 {
    if (value === 1) return 1
    if (value === 2) return 2
    return 0
  }

  return {
    t,
    artplayerHost,
    playerReady,
    draft,
    danmakuVisible,
    danmakuMode,
    danmakuColor,
    stylePanelOpen,
    styleAnchorRef,
    DANMAKU_MODES,
    DANMAKU_COLORS,
    setDanmakuMode,
    setDanmakuColor,
    toggleStylePanel,
    closeStylePanel,
    submitDanmaku,
    requestAuth,
    injectRemoteDanmaku,
    getCurrentTime
  }
}
