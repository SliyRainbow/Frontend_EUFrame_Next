import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n, useRoute, useRuntimeConfig } from '#imports'
import { DANMAKU_MAX_LENGTH, sanitizeDanmaku } from '../../features/content/model/danmakuText'
import {
  DANMAKU_DISPLAY_AREA_OPTIONS,
  DANMAKU_FONT_SIZE_RANGE,
  DANMAKU_OPACITY_RANGE,
  DANMAKU_SPEED_RANGE,
  displayAreaToMargin,
  getAllowedDanmakuModes,
  type DanmakuDisplayArea,
  type DanmakuMode
} from '../../features/content/model/danmakuPreferences'
import { useAuthSession } from '../auth/useAuthSession'
import { useDialogFocusTrap } from '../ui/useDialogFocusTrap'
import { useRequestScope } from '../ui/useRequestScope'
import { useVideoSubtitles } from './useVideoSubtitles'
import { useDanmakuPreferences, type AddDanmakuKeywordError, type AddDanmakuRegexError } from './useDanmakuPreferences'
import {
  buildVideoResumeKey,
  formatResumeTimestamp,
  isNearVideoEnd,
  isResumablePosition,
  parseUrlTimestampQuery,
  useVideoResumeStore,
  VIDEO_RESUME_SAVE_INTERVAL_MS
} from './useVideoResumeStore'
import { resolveMediaReadRequest } from '../../features/media/api/read'
import { prepareFmp4Stream } from '../../features/media/player/fmp4Session'
import { createVideoSourceSwitcher, resumeVideoPlayback, videoPlaybackPlugin } from '../../runtime/videoPlayback.client'
import type { VideoDanmakuDTO } from '../../features/content/model/videoDetail'
import type {
  ArtplayerInstance,
  DanmukuPluginInstance,
  VideoPlayerPanelEmit,
  VideoPlayerPanelProps,
  VideoResumeNotice
} from './videoPlayerTypes'

export type { VideoPlayerPanelEmit, VideoPlayerPanelProps } from './videoPlayerTypes'

export function useVideoPlayerPanel(
  props: Readonly<Required<VideoPlayerPanelProps>>,
  emit: VideoPlayerPanelEmit
) {
  const { t } = useI18n()
  const route = useRoute()
  const config = useRuntimeConfig()
  const apiBase = (config.public.apiBase as string | undefined) || undefined

  const artplayerHost = ref<HTMLDivElement | null>(null)
  const playerState = ref<'loading' | 'ready' | 'error'>('loading')
  const draft = ref('')

  const RESUME_NOTICE_DURATION_MS = 6_000
  const resumeStore = useVideoResumeStore()
  const resumeNotice = ref<VideoResumeNotice | null>(null)
  let resumeNoticeTimer: ReturnType<typeof setTimeout> | null = null
  let activeResumeTarget: { resourceId: string; episodeId: string } | null = null
  let restoredForTargetKey: string | null = null
  let clearedResumeTargetKey: string | null = null
  let lastResumeSaveAt = 0
  let isRenewingSource = false

  const danmakuVisible = ref(true)

  const danmakuMode = ref<0 | 1 | 2>(0)
  const danmakuColor = ref<string>('#FFFFFF')
  const stylePanelOpen = ref(false)
  const styleAnchorRef = ref<HTMLElement | null>(null)
  const stylePanelRef = ref<HTMLElement | null>(null)
  const styleToggleRef = ref<HTMLButtonElement | null>(null)
  const settingsPanelOpen = ref(false)
  const settingsAnchorRef = ref<HTMLElement | null>(null)
  const settingsPanelRef = ref<HTMLElement | null>(null)
  const settingsToggleRef = ref<HTMLButtonElement | null>(null)
  const keywordDraft = ref('')
  const keywordError = ref<AddDanmakuKeywordError | null>(null)
  const regexDraft = ref('')
  const regexError = ref<AddDanmakuRegexError | null>(null)

  const danmakuPrefs = useDanmakuPreferences()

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
    if (stylePanelOpen.value) settingsPanelOpen.value = false
  }

  function closeStylePanel() {
    stylePanelOpen.value = false
  }

  function toggleSettingsPanel() {
    settingsPanelOpen.value = !settingsPanelOpen.value
    if (settingsPanelOpen.value) stylePanelOpen.value = false
  }

  function closeSettingsPanel() {
    settingsPanelOpen.value = false
  }

  const { handleKeydown: handleSettingsPanelKeydown } = useDialogFocusTrap({
    open: settingsPanelOpen,
    container: settingsPanelRef,
    fallbackFocus: settingsToggleRef,
    trapTab: false,
    onClose: closeSettingsPanel,
    shouldRestoreFocus: () => !stylePanelOpen.value
  })

  const { handleKeydown: handleStylePanelKeydown } = useDialogFocusTrap({
    open: stylePanelOpen,
    container: stylePanelRef,
    fallbackFocus: styleToggleRef,
    trapTab: false,
    onClose: closeStylePanel,
    shouldRestoreFocus: () => !settingsPanelOpen.value
  })

  function submitKeywordFilter() {
    const result = danmakuPrefs.addKeyword(keywordDraft.value)
    if (result.ok) {
      keywordDraft.value = ''
      keywordError.value = null
    } else if ('error' in result) {
      keywordError.value = result.error
    }
  }

  function submitRegexFilter() {
    const result = danmakuPrefs.addRegex(regexDraft.value)
    if (result.ok) {
      regexDraft.value = ''
      regexError.value = null
    } else if ('error' in result) {
      regexError.value = result.error
    }
  }

  function setShieldModeAllowed(mode: DanmakuMode, allowed: boolean) {
    danmakuPrefs.setModeAllowed(mode, allowed)
  }

  function setDanmakuOpacity(opacity: number) {
    danmakuPrefs.updateDisplay({ opacity })
  }

  function setDanmakuSpeed(speed: number) {
    danmakuPrefs.updateDisplay({ speed })
  }

  function setDanmakuFontSize(fontSize: number) {
    danmakuPrefs.updateDisplay({ fontSize })
  }

  function setDanmakuDisplayArea(displayArea: DanmakuDisplayArea) {
    danmakuPrefs.updateDisplay({ displayArea }, { immediate: true })
  }

  function flushDanmakuPreferences() {
    danmakuPrefs.flushPreferences()
  }

  function resetDanmakuSettings() {
    danmakuPrefs.resetPreferences()
    keywordError.value = null
    regexError.value = null
  }

  function handleDocumentClickForPopovers(event: MouseEvent) {
    const target = event.target as Node | null
    if (stylePanelOpen.value) {
      const anchor = styleAnchorRef.value
      if (anchor && (!target || !anchor.contains(target))) {
        closeStylePanel()
      }
    }
    if (settingsPanelOpen.value) {
      const anchor = settingsAnchorRef.value
      if (anchor && (!target || !anchor.contains(target))) {
        closeSettingsPanel()
      }
    }
  }

  let instance: ArtplayerInstance | null = null
  let activeSourceUrl: string | null = null
  let activeGrantExpiry = Number.POSITIVE_INFINITY
  let activeFmp4Session: { destroy: () => void } | null = null
  let disposed = false

  function releaseFmp4Session() {
    activeFmp4Session?.destroy()
    activeFmp4Session = null
  }
  let mounted = false
  let switching: Promise<unknown> = Promise.resolve()
  let resumeAfterSourceSwitch = false
  const sourceSwitcher = createVideoSourceSwitcher()
  const { sessionKey } = useAuthSession()
  const playerIdentity = computed(() => JSON.stringify([sessionKey.value, props.player.sourceUrl, props.player.subtitles]))
  const playerRequests = useRequestScope(playerIdentity)
  const { apply: applySubtitles, clear: releaseSubtitleSources } = useVideoSubtitles(playerIdentity, () => instance)

  function clearResumeNoticeTimer() {
    if (resumeNoticeTimer !== null) {
      clearTimeout(resumeNoticeTimer)
      resumeNoticeTimer = null
    }
  }

  function dismissResumeNotice() {
    clearResumeNoticeTimer()
    resumeNotice.value = null
  }

  function showResumeNotice(seconds: number) {
    clearResumeNoticeTimer()
    resumeNotice.value = {
      seconds,
      formattedTime: formatResumeTimestamp(seconds)
    }
    resumeNoticeTimer = setTimeout(() => {
      resumeNoticeTimer = null
      resumeNotice.value = null
    }, RESUME_NOTICE_DURATION_MS)
  }

  function resolveMediaDuration(art: ArtplayerInstance | null): number {
    if (!art) return 0
    if (typeof art.duration === 'number' && Number.isFinite(art.duration) && art.duration > 0) {
      return art.duration
    }
    const videoDuration = art.video?.duration
    if (typeof videoDuration === 'number' && Number.isFinite(videoDuration) && videoDuration > 0) {
      return videoDuration
    }
    return 0
  }

  function currentResumeTarget(): { resourceId: string; episodeId: string } {
    return activeResumeTarget ?? { resourceId: props.resourceId, episodeId: props.episodeId }
  }

  function savePlaybackPosition(force = false) {
    if (props.preview || !instance) return
    const target = currentResumeTarget()
    const targetKey = buildVideoResumeKey(target.resourceId, target.episodeId)
    if (!targetKey) return
    const currentTime = typeof instance.currentTime === 'number' && Number.isFinite(instance.currentTime)
      ? instance.currentTime
      : 0
    const duration = resolveMediaDuration(instance)
    if (isNearVideoEnd(currentTime, duration)) {
      if (clearedResumeTargetKey === targetKey) return
      resumeStore.clear(target.resourceId, target.episodeId)
      clearedResumeTargetKey = targetKey
      lastResumeSaveAt = 0
      return
    }
    if (!isResumablePosition(currentTime, duration)) return
    const now = Date.now()
    if (!force && lastResumeSaveAt > 0 && now - lastResumeSaveAt < VIDEO_RESUME_SAVE_INTERVAL_MS) return
    if (resumeStore.save(target.resourceId, target.episodeId, currentTime, duration, now)) {
      clearedResumeTargetKey = null
      lastResumeSaveAt = now
    }
  }

  function clearSavedPlaybackPosition() {
    if (props.preview) return
    const target = currentResumeTarget()
    const targetKey = buildVideoResumeKey(target.resourceId, target.episodeId)
    resumeStore.clear(target.resourceId, target.episodeId)
    clearedResumeTargetKey = targetKey
    lastResumeSaveAt = 0
  }

  function maybeRestorePlaybackPosition() {
    if (props.preview || !instance || isRenewingSource) return
    const target = currentResumeTarget()
    const targetKey = buildVideoResumeKey(target.resourceId, target.episodeId)
    const duration = resolveMediaDuration(instance)

    const explicitTimestamp = parseUrlTimestampQuery(route.query as Record<string, unknown>)
    if (explicitTimestamp !== null) {
      const explicitKey = targetKey ?? '__url_timestamp__'
      if (restoredForTargetKey === explicitKey) return
      restoredForTargetKey = explicitKey
      if (explicitTimestamp > 0) {
        const clamped = duration > 0 ? Math.min(explicitTimestamp, Math.max(0, duration - 0.5)) : explicitTimestamp
        instance.currentTime = clamped
        emit('time-change', Math.floor(clamped))
      }
      dismissResumeNotice()
      return
    }

    if (!targetKey || restoredForTargetKey === targetKey) return
    restoredForTargetKey = targetKey

    const saved = resumeStore.get(target.resourceId, target.episodeId)
    if (!saved) return
    const effectiveDuration = duration > 0 ? duration : saved.duration
    if (!isResumablePosition(saved.seconds, effectiveDuration)) return

    instance.currentTime = saved.seconds
    emit('time-change', Math.floor(saved.seconds))
    showResumeNotice(saved.seconds)
  }

  function restartFromBeginning() {
    clearSavedPlaybackPosition()
    dismissResumeNotice()
    if (!instance) return
    instance.currentTime = 0
    emit('time-change', 0)
  }

  function handlePageHideOrUnload() {
    savePlaybackPosition(true)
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
    const sourceUrl = props.player.sourceUrl
    if (!sourceUrl || disposed) return
    playerState.value = 'loading'
    const request = playerRequests.begin(true)
    try {
      const [{ default: Artplayer }, danmakuModule, access] = await Promise.all([
        import('artplayer'),
        // 预览不带弹幕，插件也不必下载
        props.preview ? null : import('artplayer-plugin-danmuku'),
        resolveMediaReadRequest(sourceUrl, { apiBase, signal: request.signal })
      ])
      if (!request.current() || disposed || !artplayerHost.value) return

      const preparedFmp4 = access.expiresAt
        ? await prepareFmp4Stream({ url: access.url, credentials: access.credentials, signal: request.signal })
        : null
      if (!request.current() || disposed || !artplayerHost.value) {
        preparedFmp4?.destroy()
        return
      }

      const artOptions: Record<string, unknown> = {
        container: artplayerHost.value,
        url: preparedFmp4 ? preparedFmp4.objectUrl : access.url,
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
        // Per-episode playback resume is managed by useVideoResumeStore instead of Artplayer's URL-keyed autoPlayback.
        autoPlayback: false,
        airplay: true,                // AirPlay 投屏
        hotkey: true,                 // 键盘快捷键（空格暂停、方向键快进快退、音量调节等）
        subtitleOffset: true,         // 字幕时间偏移微调（设置面板中出现）

        lock: true,                   // 锁定按钮：防止误触
        gesture: true,                // 滑动手势：左右快进快退、上下音量/亮度
        fastForward: true,            // 长按快进（抖音/B站同款）
        autoOrientation: true,        // 全屏时自动横屏

        theme: '#3b82f6',
        lang: navigator.language?.toLowerCase().startsWith('zh') ? 'zh-cn' : 'en',
        // Gateway grants require cookies; provider presigns use anonymous CORS; local MSE blob URLs use no CORS attr.
        moreVideoAttr: preparedFmp4
          ? { preload: 'auto' }
          : { crossOrigin: access.credentials === 'include' ? 'use-credentials' : 'anonymous', preload: 'metadata' },

        contextmenu: [
          // 不提供「复制视频地址」：片源地址只给本页播放用，复制出去也打不开
          { html: t('video.detail.menu.videoStats'), click: (art: unknown) => { try { const a = art as Record<string, Record<string, boolean>>; if (a?.info) a.info.show = true } catch (_e) { /* noop */ } } }
        ],

        plugins: [videoPlaybackPlugin, ...(danmakuModule ? [
          danmakuModule.default({
            danmuku: mapDanmakuForPlugin(props.danmaku),
            speed: danmakuPrefs.preferences.value.display.speed,
            opacity: danmakuPrefs.preferences.value.display.opacity,
            fontSize: danmakuPrefs.preferences.value.display.fontSize,
            margin: displayAreaToMargin(danmakuPrefs.preferences.value.display.displayArea),
            modes: getAllowedDanmakuModes(danmakuPrefs.preferences.value.shield),
            filter: (danmu: { text?: string; mode?: number }) => danmakuPrefs.isDanmakuAllowed(danmu),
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
                // artplayer-plugin-danmuku 5 renders textContent; escaping here displays entities.
                danmu.text = text
                emit('danmaku-send', { text, color, mode })
              }
              return true
            }
          })
        ] : [])]
      }
      if (props.player.posterUrl) {
        artOptions.poster = props.player.posterUrl
      }
      // Artplayer 的构造签名带大量可选项与自有实例类型，本地只声明用到的 ArtplayerInstance；
      // 这是动态 import 的第三方播放器边界，其余代码只依赖本地契约。
      // eslint-disable-next-line no-restricted-syntax -- 第三方播放器类型边界，见上
      instance = new (Artplayer as unknown as new (opts: Record<string, unknown>) => ArtplayerInstance)(artOptions)
      if (preparedFmp4) {
        activeFmp4Session = instance.video
          ? preparedFmp4.attach(instance.video, () => { void renewExpiredSource() })
          : preparedFmp4
      }
      activeSourceUrl = sourceUrl
      activeGrantExpiry = access.expiresAt ? Date.parse(access.expiresAt) : Number.POSITIVE_INFINITY
      activeResumeTarget = props.preview ? null : { resourceId: props.resourceId, episodeId: props.episodeId }
      restoredForTargetKey = null
      clearedResumeTargetKey = null
      lastResumeSaveAt = 0
      dismissResumeNotice()
      instance.on?.('video:error', () => { void renewExpiredSource() })
      void applySubtitles(props.player.subtitles, sourceUrl)

      applyEmitterGuestState()
      let lastSecond = -1
      instance.on?.('video:timeupdate', () => {
        savePlaybackPosition(false)
        const second = Math.floor(instance?.currentTime ?? 0)
        if (second === lastSecond) return
        lastSecond = second
        emit('time-change', second)
      })
      if (!props.preview) {
        instance.on?.('video:pause', () => {
          savePlaybackPosition(true)
        })
        instance.on?.('video:loadedmetadata', () => {
          maybeRestorePlaybackPosition()
        })
        instance.on?.('video:ended', () => {
          clearSavedPlaybackPosition()
          dismissResumeNotice()
          emit('ended')
        })
      }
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

      playerState.value = 'ready'
    } catch {
      if (request.current() && !disposed) {
        disposeArtplayer()
        playerState.value = 'error'
      }
    } finally {
      request.finish()
    }
  }

  function retryPlayer() {
    if (playerState.value === 'error') void bootstrapArtplayer()
  }

  /** Reauthorize an expired link on a failed range read without restarting the episode. */
  async function renewExpiredSource() {
    const art = instance
    const source = activeSourceUrl
    if (!art || !source || disposed || activeGrantExpiry > Date.now() + 5_000) return
    activeGrantExpiry = Number.POSITIVE_INFINITY
    const position = art.currentTime ?? 0
    const resume = art.playing
    const request = playerRequests.begin(true)
    const playbackRequest = { current: () => instance === art && request.current(), signal: request.signal }
    switching = switching.catch(() => undefined).then(async () => {
      try {
        const access = await resolveMediaReadRequest(source, { apiBase, signal: request.signal })
        if (!playbackRequest.current() || props.player.sourceUrl !== source) return
        const preparedFmp4 = access.expiresAt && art.video
          ? await prepareFmp4Stream({ url: access.url, credentials: access.credentials, signal: request.signal })
          : null
        if (!playbackRequest.current() || props.player.sourceUrl !== source) {
          preparedFmp4?.destroy()
          return
        }
        releaseFmp4Session()
        isRenewingSource = true
        try {
          if (preparedFmp4 && art.video) {
            art.video.removeAttribute('crossorigin')
            activeFmp4Session = preparedFmp4.attach(art.video, () => { void renewExpiredSource() })
            await sourceSwitcher.switchSource(art, preparedFmp4.objectUrl, false, playbackRequest)
          } else {
            if (art.video) art.video.crossOrigin = access.credentials === 'include' ? 'use-credentials' : 'anonymous'
            await sourceSwitcher.switchSource(art, access.url, false, playbackRequest)
          }
          if (!playbackRequest.current()) return
          activeGrantExpiry = access.expiresAt ? Date.parse(access.expiresAt) : Number.POSITIVE_INFINITY
          art.currentTime = position
          if (resume) await resumeVideoPlayback(art, playbackRequest)
        } finally {
          isRenewingSource = false
        }
      } catch {
        // Keep the player's visible load error; repeated failures must not create an authorization loop.
      } finally {
        request.finish()
      }
    })
    await switching
  }

  function disposeArtplayer() {
    sourceSwitcher.clear()
    releaseFmp4Session()
    activeSourceUrl = null
    activeGrantExpiry = Number.POSITIVE_INFINITY
    resumeAfterSourceSwitch = false
    playerState.value = 'loading'
    if (!instance) return
    try {
      instance.destroy?.(true)
    } catch (err) {
      if (typeof console !== 'undefined') {
        console.warn('[VideoPlayerPanel] 销毁 Artplayer 失败：', err)
      }
    } finally {
      instance = null
    }
  }

  function unbindGuestLoginGate() {
    if (typeof document === 'undefined') return
    document.removeEventListener('click', handleEmitterClick, true)
    document.removeEventListener('keydown', handleEmitterKeydown, true)
  }

  onMounted(() => {
    mounted = true
    void bootstrapArtplayer()
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', handlePageHideOrUnload)
      window.addEventListener('beforeunload', handlePageHideOrUnload)
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('click', handleDocumentClickForPopovers)
      // 捕获阶段：要赶在插件自己的监听器之前（见 handleGuestLoginGate）
      document.addEventListener('click', handleEmitterClick, true)
      document.addEventListener('keydown', handleEmitterKeydown, true)
    }
  })

  onBeforeUnmount(() => {
    savePlaybackPosition(true)
    dismissResumeNotice()
    disposed = true
    disposeArtplayer()
    releaseSubtitleSources()
    unbindGuestLoginGate()
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', handlePageHideOrUnload)
      window.removeEventListener('beforeunload', handlePageHideOrUnload)
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('click', handleDocumentClickForPopovers)
    }
  })

  // Session checks also happen on window focus. Revalidate subtitles without reloading an
  // unchanged video: switchUrl resets playback position, speed and buffered data.
  // Actual source switches cannot be cancelled, so serialize them and track the settled URL.
  watch(playerIdentity, () => {
    if (!mounted || disposed) return
    const request = playerRequests.begin(true)
    switching = switching.catch(() => undefined).then(async () => {
      try {
        if (!request.current()) return
        const next = props.player.sourceUrl
        if (!next) {
          savePlaybackPosition(true)
          dismissResumeNotice()
          disposeArtplayer()
          return
        }
        const art = instance
        const playbackRequest = { current: () => instance === art && request.current(), signal: request.signal }
        if (art && activeSourceUrl === next) {
          if (resumeAfterSourceSwitch) {
            await resumeVideoPlayback(art, playbackRequest)
            if (!request.current()) return
            resumeAfterSourceSwitch = false
          }
          if (props.player.posterUrl) art.poster = props.player.posterUrl
          await applySubtitles(props.player.subtitles, next)
          return
        }
        savePlaybackPosition(true)
        dismissResumeNotice()
        if (art?.switchUrl) {
          resumeAfterSourceSwitch ||= art.playing
          try {
            const access = await resolveMediaReadRequest(next, { apiBase, signal: request.signal })
            if (!request.current()) return
            const preparedFmp4 = access.expiresAt && art.video
              ? await prepareFmp4Stream({ url: access.url, credentials: access.credentials, signal: request.signal })
              : null
            if (!request.current()) {
              preparedFmp4?.destroy()
              return
            }
            releaseFmp4Session()
            activeResumeTarget = props.preview ? null : { resourceId: props.resourceId, episodeId: props.episodeId }
            restoredForTargetKey = null
            clearedResumeTargetKey = null
            lastResumeSaveAt = 0
            if (preparedFmp4 && art.video) {
              art.video.removeAttribute('crossorigin')
              activeFmp4Session = preparedFmp4.attach(art.video, () => { void renewExpiredSource() })
              await sourceSwitcher.switchSource(art, preparedFmp4.objectUrl, resumeAfterSourceSwitch, playbackRequest)
            } else {
              if (art.video) art.video.crossOrigin = access.credentials === 'include' ? 'use-credentials' : 'anonymous'
              await sourceSwitcher.switchSource(art, access.url, resumeAfterSourceSwitch, playbackRequest)
            }
            if (instance !== art) return
            // Even a superseded switch changed the real player; the next request must know
            // which source actually loaded before deciding whether another switch is needed.
            activeSourceUrl = next
            activeGrantExpiry = access.expiresAt ? Date.parse(access.expiresAt) : Number.POSITIVE_INFINITY
            if (!request.current()) return
            resumeAfterSourceSwitch = false
            if (props.player.posterUrl) art.poster = props.player.posterUrl
            await applySubtitles(props.player.subtitles, next)
            return
          } catch {
            if (instance === art) activeSourceUrl = null
            if (!request.current()) return
          }
        }
        disposeArtplayer()
        await bootstrapArtplayer()
      } finally {
        request.finish()
      }
    })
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
    return danmaku
      .filter((item) => danmakuPrefs.isDanmakuAllowed(item))
      .map((item) => ({
        text: item.text,
        time: item.time,
        color: item.color,
        mode: item.mode
      }))
  }

  async function reloadHistoricalDanmaku(danmaku: VideoDanmakuDTO[]) {
    const plugin = getDanmukuPlugin()
    if (!plugin?.load) return
    try {
      await plugin.load(mapDanmakuForPlugin(danmaku))
    } catch (err) {
      if (typeof console !== 'undefined') {
        console.warn('[VideoPlayerPanel] Reloading historical danmaku failed:', err)
      }
    }
  }

  function syncDanmukuPluginConfig() {
    const plugin = getDanmukuPlugin()
    if (!plugin?.config) return
    const { display, shield } = danmakuPrefs.preferences.value
    try {
      plugin.config({
        speed: display.speed,
        opacity: display.opacity,
        fontSize: display.fontSize,
        margin: displayAreaToMargin(display.displayArea),
        modes: getAllowedDanmakuModes(shield),
        filter: (danmu: { text?: string; mode?: number }) => danmakuPrefs.isDanmakuAllowed(danmu)
      })
    } catch (err) {
      if (typeof console !== 'undefined') {
        console.warn('[VideoPlayerPanel] Updating danmuku config failed:', err)
      }
    }
  }

  watch(() => props.danmaku, (danmaku) => {
    void reloadHistoricalDanmaku(danmaku)
  })

  watch(
    [
      () => danmakuPrefs.preferences.value.display.opacity,
      () => danmakuPrefs.preferences.value.display.speed,
      () => danmakuPrefs.preferences.value.display.fontSize,
      () => danmakuPrefs.preferences.value.display.displayArea
    ],
    () => {
      syncDanmukuPluginConfig()
    }
  )

  watch(
    [
      () => danmakuPrefs.preferences.value.shield.allowScroll,
      () => danmakuPrefs.preferences.value.shield.allowTop,
      () => danmakuPrefs.preferences.value.shield.allowBottom,
      () => JSON.stringify(danmakuPrefs.preferences.value.shield.keywords),
      () => JSON.stringify(danmakuPrefs.preferences.value.shield.regexes)
    ],
    () => {
      syncDanmukuPluginConfig()
      void reloadHistoricalDanmaku(props.danmaku)
    }
  )

  function injectLocalDanmaku(text: string, color: string, mode: 0 | 1 | 2): void {
    const plugin = getDanmukuPlugin()
    if (!plugin?.emit) return
    try {
      plugin.emit({
        text,
        color,
        mode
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
    injectLocalDanmaku(text, color, mode)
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
    const mode = typeof payload.mode === 'number' ? clampDanmakuMode(payload.mode) : 0
    if (!danmakuPrefs.isDanmakuAllowed({ text, mode })) return
    try {
      plugin.emit({
        text,
        color: payload.color || '#FFFFFF',
        mode,
        // The plugin only schedules a 100 ms window around the viewer's playback clock.
        // Keep future timeline points, but schedule late live events on the next frame window.
        time: Math.max((instance?.currentTime ?? 0) + 0.5,
          typeof payload.time === 'number' && Number.isFinite(payload.time) ? payload.time : 0)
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

  function seek(seconds: number): void {
    if (!instance || !Number.isFinite(seconds) || seconds < 0) return
    instance.currentTime = seconds
    emit('time-change', Math.floor(seconds))
  }

  function requestAutoplayNext(): void {
    resumeAfterSourceSwitch = true
  }

  function clampDanmakuMode(value: number): 0 | 1 | 2 {
    if (value === 1) return 1
    if (value === 2) return 2
    return 0
  }

  return {
    t,
    artplayerHost,
    playerState,
    retryPlayer,
    resumeNotice,
    restartFromBeginning,
    dismissResumeNotice,
    draft,
    danmakuVisible,
    danmakuMode,
    danmakuColor,
    stylePanelOpen,
    styleAnchorRef,
    stylePanelRef,
    styleToggleRef,
    handleStylePanelKeydown,
    settingsPanelOpen,
    settingsAnchorRef,
    settingsPanelRef,
    settingsToggleRef,
    handleSettingsPanelKeydown,
    keywordDraft,
    keywordError,
    regexDraft,
    regexError,
    danmakuPreferences: danmakuPrefs.preferences,
    DANMAKU_MODES,
    DANMAKU_COLORS,
    DANMAKU_OPACITY_RANGE,
    DANMAKU_SPEED_RANGE,
    DANMAKU_FONT_SIZE_RANGE,
    DANMAKU_DISPLAY_AREA_OPTIONS,
    setDanmakuMode,
    setDanmakuColor,
    toggleStylePanel,
    closeStylePanel,
    toggleSettingsPanel,
    closeSettingsPanel,
    setShieldModeAllowed,
    submitKeywordFilter,
    removeKeywordFilter: danmakuPrefs.removeKeyword,
    submitRegexFilter,
    removeRegexFilter: danmakuPrefs.removeRegex,
    setDanmakuOpacity,
    setDanmakuSpeed,
    setDanmakuFontSize,
    setDanmakuDisplayArea,
    flushDanmakuPreferences,
    resetDanmakuSettings,
    submitDanmaku,
    requestAuth,
    injectRemoteDanmaku,
    getCurrentTime,
    seek,
    requestAutoplayNext
  }
}
