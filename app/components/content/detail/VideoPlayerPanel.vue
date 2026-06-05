<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { DANMAKU_MAX_LENGTH, sanitizeDanmaku } from '../../../utils/sanitizeDanmaku'
import type { VideoDanmakuDTO, VideoPlayerDTO } from '../../../services/content/video-detail'

const { t } = useI18n()

const props = withDefaults(defineProps<{
  player: VideoPlayerDTO
  danmaku?: VideoDanmakuDTO[]
  /** 实时在看人数；来自 WebSocket /topic/video.stats 推送或 REST /stats 快照 */
  watching?: number
  /**
   * 当前用户是否被允许发送弹幕（通常等于"是否已登录"）。
   * false 时：外部发送栏与全屏内置发射器都只 emit 事件让父组件唤起登录对话框，
   * 既不会本地注入到画面，也不会让插件把弹幕飘出去——避免游客自欺欺人地"看见"自己发的弹幕。
   */
  canSendDanmaku?: boolean
}>(), {
  danmaku: () => [],
  watching: 0,
  canSendDanmaku: true
})

const emit = defineEmits<{
  /**
   * 用户在外部输入栏或全屏内置发射器中提交一条弹幕。
   * color/mode 由用户在样式面板中选择（默认白色滚动），父组件应原样透传到后端，
   * 让别的观众看到的颜色/位置与发送者一致。
   */
  (e: 'danmaku-send', payload: { text: string; color: string; mode: 0 | 1 | 2 }): void
  /**
   * 游客（!canSendDanmaku）尝试发送弹幕时触发；父组件应据此唤起登录/注册对话框。
   * mode 区分用户具体点的是“登录”链接还是“注册”链接。
   */
  (e: 'request-auth', mode: 'login' | 'register'): void
}>()

const artplayerHost = ref<HTMLDivElement | null>(null)
const playerReady = ref(false)
const draft = ref('')

/**
 * 弹幕可见性状态：跟踪播放器内置弹幕开关（artplayerPluginDanmuku:show/hide）。
 * 对齐 B 站逻辑：关闭弹幕 → 不能发弹幕，外部输入栏和全屏发射器都禁用。
 */
const danmakuVisible = ref(true)

/**
 * 弹幕样式状态：
 *   - mode: 0 滚动 / 1 顶部 / 2 底部，对齐 artplayer-plugin-danmuku 的 mode 协议
 *   - color: CSS 颜色字符串（'#RRGGBB'），由调色板选择，默认白色
 *
 * 这两个值随 submitDanmaku / beforeEmit 一起 emit 给父组件，父组件再把它们带到
 * STOMP/REST 后端。同时也作为 injectLocalDanmaku 本地注入的样式参数，让用户立刻
 * 看到自己想要的颜色/位置，无需等待后端 echo。
 */
const danmakuMode = ref<0 | 1 | 2>(0)
const danmakuColor = ref<string>('#FFFFFF')
const stylePanelOpen = ref(false)
const styleAnchorRef = ref<HTMLElement | null>(null)

interface DanmakuModeOption { value: 0 | 1 | 2; label: string; icon: string }
// 改成 computed：当用户切换 i18n locale 时，模式标签也跟着切换
const DANMAKU_MODES = computed<DanmakuModeOption[]>(() => [
  { value: 0, label: t('video.detail.modes.scroll'), icon: 'i-lucide-arrow-right-left' },
  { value: 1, label: t('video.detail.modes.top'), icon: 'i-lucide-align-vertical-justify-start' },
  { value: 2, label: t('video.detail.modes.bottom'), icon: 'i-lucide-align-vertical-justify-end' }
])

// B 站风格的 14 色调色板（去掉颜色相近的项），最后一行第一个是默认白色。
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

/**
 * 点击调色板容器外部时关闭面板。绑在 document 上，组件卸载时解绑。
 */
function handleDocumentClickForStylePanel(event: MouseEvent) {
  if (!stylePanelOpen.value) return
  const anchor = styleAnchorRef.value
  if (!anchor) return
  const target = event.target as Node | null
  if (target && anchor.contains(target)) return
  closeStylePanel()
}

interface DanmukuPluginInstance {
  emit?: (item: { text: string; color?: string; mode?: 0 | 1 | 2; time?: number }) => void
}

interface ArtplayerInstance {
  destroy?: (removeHTML?: boolean) => void
  on?: (event: string, handler: (...args: unknown[]) => void) => void
  currentTime?: number
  plugins?: Record<string, unknown>
  fullscreen?: boolean
  fullscreenWeb?: boolean
  switchUrl?: (url: string, name?: string) => Promise<void>
}

let instance: ArtplayerInstance | null = null
let disposed = false

/**
 * 退出 artplayer 的真全屏 / 网页全屏。
 * 游客在全屏发射器里尝试发送弹幕时调用——因为登录对话框在浏览器
 * Fullscreen API 下无法渲染到 artplayer 之外，必须先退出全屏才能让
 * 父组件的 AuthDialog 可见。
 */
function exitArtplayerFullscreen() {
  if (!instance) return
  try {
    if (instance.fullscreen) instance.fullscreen = false
  } catch (_e) {
    // 忽略
  }
  try {
    if (instance.fullscreenWeb) instance.fullscreenWeb = false
  } catch (_e) {
    // 忽略
  }
}

/**
 * 给 artplayer-plugin-danmuku 的全屏内置发射器 input 真正打上 readonly + 占位提示。
 * CSS 只能视觉禁用，但用户依旧能用键盘往里输入字符；这里直接操作 DOM，
 * 让游客在全屏下打开发射器也无法输入任何字符（聚焦不会被阻止，但击键不生效）。
 *
 * 时机：
 *   - 初次构建播放器后调用一次（插件在 new Artplayer 时同步把 .apd-emitter 挂到 DOM 上）；
 *   - canSendDanmaku 切换（登录/登出）时重新应用；
 *   - artplayer 进出全屏时再保险一次，防止插件在 mode 切换时重置 input。
 */
function applyEmitterGuestState() {
  const host = artplayerHost.value
  if (!host) return
  // 插件实际 DOM：.apd-emitter 容器 → 内含 input.apd-emitter-input
  const inputs = host.querySelectorAll<HTMLInputElement>('.apd-emitter input, .apd-emitter-input')
  inputs.forEach((input) => {
    if (!danmakuVisible.value) {
      // 弹幕已关闭：不允许输入，对齐 B 站"不看弹幕就不能发弹幕"
      input.setAttribute('readonly', 'readonly')
      input.value = ''
      input.placeholder = t('video.detail.danmakuPlaceholderOff')
    } else if (props.canSendDanmaku) {
      input.removeAttribute('readonly')
      input.placeholder = t('video.detail.danmakuPlaceholder')
    } else {
      input.setAttribute('readonly', 'readonly')
      // 顺手把已有草稿清空，防止登出瞬间上一位用户的输入残留
      input.value = ''
      input.placeholder = t('video.detail.sendGuestNotice')
    }
  })
}

async function bootstrapArtplayer() {
  if (typeof window === 'undefined') return
  if (!props.player.sourceUrl) return
  try {
    const [{ default: Artplayer }, { default: artplayerPluginDanmuku }] = await Promise.all([
      import('artplayer'),
      import('artplayer-plugin-danmuku')
    ])
    if (disposed || !artplayerHost.value) return

    // artplayer 5.x 严格校验 poster 必须为 string；空值时直接省略该字段。
    const artOptions: Record<string, unknown> = {
      container: artplayerHost.value,
      url: props.player.sourceUrl,
      volume: 0.6,
      autoplay: false,

      // ─── 基础功能 ───
      pip: true,                    // 画中画
      autoSize: false,              // 不自动调整视频尺寸（我们用 aspect-video 容器控制）
      autoMini: true,               // 离开视口时自动迷你播放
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
      autoPlayback: true,           // 记忆上次播放位置
      airplay: true,                // AirPlay 投屏
      hotkey: true,                 // 键盘快捷键（空格暂停、方向键快进快退、音量调节等）
      subtitleOffset: true,         // 字幕时间偏移微调（设置面板中出现）

      // ─── 移动端增强 ───
      lock: true,                   // 锁定按钮：防止误触
      gesture: true,                // 滑动手势：左右快进快退、上下音量/亮度
      fastForward: true,            // 长按快进（抖音/B站同款）
      autoOrientation: true,        // 全屏时自动横屏

      // ─── 主题与外观 ───
      theme: '#3b82f6',
      lang: navigator.language?.toLowerCase().startsWith('zh') ? 'zh-cn' : 'en',
      moreVideoAttr: { crossOrigin: 'anonymous', preload: 'auto' },

      // ─── 右键菜单 ───
      contextmenu: [
        { html: t('video.detail.menu.videoStats'), click: (art: unknown) => { try { const a = art as Record<string, Record<string, boolean>>; if (a?.info) a.info.show = true } catch (_e) { /* noop */ } } },
        { html: t('video.detail.menu.copyUrl'), click: () => { try { void navigator.clipboard.writeText(props.player.sourceUrl) } catch (_e) { /* noop */ } } }
      ],

      // ─── 插件 ───
      plugins: [
        artplayerPluginDanmuku({
          danmuku: props.danmaku.map((item) => ({
            text: item.text,
            time: item.time,
            color: item.color,
            mode: item.mode
          })),
          speed: 5,
          opacity: 1,
          fontSize: 22,
          synchronousPlayback: true,
          antiOverlap: true,          // 防重叠：弹幕不会互相遮挡
          // 弹幕热力图：进度条上显示弹幕密度。仅在有弹幕数据时启用——
          // 空数据下插件内部对密度做归一化时会除以 0 产出 NaN，导致控制台
          // 出现 "<stop> attribute offset: Expected number or percentage, NaN%" 报错。
          heatmap: props.danmaku.length > 0,
          lockTime: 5,                // 发送冷却 5 秒，防止刷屏
          maxLength: DANMAKU_MAX_LENGTH,             // 单条弹幕最长 100 字
          theme: 'dark',              // 全屏发射器暗色主题
          // 初始关闭：插件自带 CSS 会令 .apd-emitter 在非全屏下隐藏；
          // 全屏 / 网页全屏时我们用 <style> 中的覆盖规则强制 display: flex，
          // 让 artplayer 自带的弹幕输入框只在全屏中出现，行为对齐 B 站。
          emitter: false,
          // 用户在全屏下通过插件自带发射器提交时，转发到我们的 danmaku-send 事件，
          // 让页面走 STOMP/REST 后端持久化。
          // 关键：未登录时返回 false，artplayer-plugin-danmuku 就不会把这条弹幕注入到画面；
          // 同时主动退出全屏 + 唤起登录对话框，避免游客在全屏遮罩下看不到登录入口。
          // 已登录时，把插件给的 color/mode（来自原生发射器顶部的颜色/位置选择条）也带回后端，
          // 与我们外部输入栏走完全相同的 payload 形态。
          beforeEmit(danmu) {
            const text = sanitizeDanmaku(danmu?.text)
            // 弹幕已关闭：对齐 B 站"不看弹幕就不能发弹幕"，拦截注入。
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
              emit('danmaku-send', { text, color, mode })
            }
            return true
          }
        })
      ]
    }
    if (props.player.posterUrl) {
      artOptions.poster = props.player.posterUrl
    }
    instance = new (Artplayer as unknown as new (opts: Record<string, unknown>) => ArtplayerInstance)(artOptions)

    // 插件在 new Artplayer 时会同步把 .apd-emitter 挂到容器内，但部分版本会等到
    // 'ready' 事件后才完成；两次都尝试一下，第二次会覆盖第一次（idempotent）。
    applyEmitterGuestState()
    try {
      instance.on?.('ready', () => applyEmitterGuestState())
    } catch (_e) {
      // 老版本 artplayer 可能不支持 on('ready')，忽略。
    }

    // 监听弹幕开关事件：对齐 B 站"不看弹幕就不能发弹幕"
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
      // 忽略
    }

    playerReady.value = true
  } catch (err) {
    // 任何加载失败均不阻塞页面，保留静态 fallback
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

onMounted(() => {
  void bootstrapArtplayer()
  if (typeof document !== 'undefined') {
    document.addEventListener('click', handleDocumentClickForStylePanel)
  }
})

onBeforeUnmount(() => {
  disposed = true
  disposeArtplayer()
  if (typeof document !== 'undefined') {
    document.removeEventListener('click', handleDocumentClickForStylePanel)
  }
})

watch(() => props.player.sourceUrl, async (next, prev) => {
  if (next === prev || !next) return
  // 优先使用 artplayer 的 switchUrl 做无缝切换（保留 DOM、不重建实例），
  // 体验更流畅；仅在 switchUrl 不可用时才走 destroy + rebuild 的兜底路径。
  if (instance?.switchUrl) {
    try {
      await instance.switchUrl(next)
      return
    } catch (_e) {
      // switchUrl 失败（极少见），fallback 到 destroy + rebuild
    }
  }
  disposeArtplayer()
  disposed = false
  await bootstrapArtplayer()
})

// canSendDanmaku 切换（登录/登出）：立刻把全屏发射器 input 的 readonly + placeholder
// 同步过去；不需要重建 artplayer 实例，仅 DOM 属性切换。
watch(() => props.canSendDanmaku, () => {
  applyEmitterGuestState()
})

// danmakuVisible 切换（弹幕开关）：同步全屏发射器 + 关闭样式面板
watch(danmakuVisible, () => {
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
  // 未登录：直接唤起登录对话框，不读取草稿、不本地注入、不向后端发任何请求。
  if (!props.canSendDanmaku) {
    exitArtplayerFullscreen()
    emit('request-auth', 'login')
    return
  }
  // 弹幕已关闭：对齐 B 站"不看弹幕就不能发弹幕"，静默忽略。
  if (!danmakuVisible.value) return
  const text = sanitizeDanmaku(draft.value)
  if (!text) return
  const color = danmakuColor.value
  const mode = danmakuMode.value
  injectLocalDanmaku(text, color, mode)
  emit('danmaku-send', { text, color, mode })
  draft.value = ''
  // 发送完成后关闭样式面板，行为对齐 B 站
  stylePanelOpen.value = false
}

function requestAuth(mode: 'login' | 'register') {
  exitArtplayerFullscreen()
  emit('request-auth', mode)
}

/**
 * 父组件透传：把 WebSocket 收到的远端弹幕注入到画面。
 * mode/color 走远端给的值，time 默认拿当前播放时间，让远端弹幕“即刻飘出”。
 */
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

defineExpose({
  injectRemoteDanmaku,
  getCurrentTime
})
</script>

<template>
  <section data-testid="video-player-panel" class="overflow-hidden rounded-xl border border-slate-100 bg-white shadow-lg shadow-slate-200/60 dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/20">
    <div data-testid="artplayer-container" class="relative isolate aspect-video overflow-hidden bg-slate-950 text-white">
      <div ref="artplayerHost" data-testid="artplayer-host" :data-guest="canSendDanmaku ? null : 'true'" class="absolute inset-0 h-full w-full" :class="playerReady ? '' : 'pointer-events-none opacity-0'" />
      <!-- 播放器加载前的骨架占位：纯灰色 animate-pulse，跟详情页其它区域风格一致。
           不再渲染海报 + 假播放按钮 + 假控件条——避免被误以为是真播放器。 -->
      <div
        v-if="!playerReady"
        data-testid="video-player-skeleton"
        class="absolute inset-0 animate-pulse bg-slate-200 dark:bg-slate-800"
        aria-hidden="true"
      />
    </div>
    <div data-testid="danmaku-input-bar" class="flex items-center gap-3 border-t border-slate-100 bg-slate-50 px-5 py-4 text-sm dark:border-slate-800 dark:bg-slate-900/60">
      <span data-testid="watching-count" class="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
        <span aria-hidden="true" class="relative flex size-2">
          <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-pink-400 opacity-70" />
          <span class="relative inline-flex size-2 rounded-full bg-pink-500" />
        </span>
        {{ watching }} {{ t('video.detail.watchingSuffix') }}
      </span>
      <span data-testid="danmaku-count" class="text-xs text-slate-400">{{ t('video.detail.danmakuCountPrefix') }} {{ player.danmakuCount }}</span>

      <!-- 已登录：B 站风格胶囊输入栏 —— [A | input | 发射] 一体式 -->
      <template v-if="canSendDanmaku">
        <div ref="styleAnchorRef" class="relative flex min-w-0 flex-1 items-center rounded-full bg-white ring-1 ring-slate-200 dark:bg-slate-950 dark:ring-slate-800" :class="!danmakuVisible && 'opacity-60'">
          <!-- 样式触发按钮：内嵌在胶囊左侧 -->
          <button
            data-testid="danmaku-style-toggle"
            type="button"
            :disabled="!danmakuVisible"
            :aria-expanded="stylePanelOpen"
            aria-haspopup="dialog"
            :title="!danmakuVisible ? t('video.detail.styleToggleTitleOff') : t('video.detail.styleToggleTitle', { mode: DANMAKU_MODES.find((m) => m.value === danmakuMode)?.label ?? t('video.detail.modes.scroll') })"
            class="flex-shrink-0 grid size-9 place-items-center rounded-full ml-1 transition hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 disabled:pointer-events-none"
            :style="{ color: danmakuColor === '#FFFFFF' ? undefined : danmakuColor }"
            @click="toggleStylePanel"
          >
            <UIcon name="i-lucide-baseline" class="size-4" />
          </button>

          <!-- 输入框：紧跟图标右侧，无独立边框 -->
          <input
            v-model="draft"
            data-testid="danmaku-input"
            :disabled="!danmakuVisible"
            class="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm text-slate-700 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed dark:text-slate-100"
            :placeholder="danmakuVisible ? t('video.detail.danmakuPlaceholder') : t('video.detail.danmakuPlaceholderOff')"
            :style="{ color: danmakuVisible && danmakuColor !== '#FFFFFF' ? danmakuColor : undefined }"
            @keyup.enter="submitDanmaku"
            @focus="closeStylePanel"
          >

          <!-- 发射按钮：内嵌在胶囊右侧 -->
          <button
            data-testid="danmaku-send-button"
            type="button"
            :disabled="!danmakuVisible"
            class="flex-shrink-0 rounded-full bg-blue-500 px-4 py-1.5 mr-1 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-400 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed dark:disabled:bg-slate-700 dark:disabled:text-slate-400"
            @click="submitDanmaku"
          >
            {{ t('video.detail.send') }}
          </button>

          <!-- 样式面板 popover：从胶囊上方弹出 -->
          <div
            v-if="stylePanelOpen"
            data-testid="danmaku-style-panel"
            role="dialog"
            class="absolute bottom-full left-0 z-20 mb-2 w-64 space-y-3 rounded-xl border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900"
          >
            <div>
              <div class="mb-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">{{ t('video.detail.styleModeLabel') }}</div>
              <div class="grid grid-cols-3 gap-1.5">
                <button
                  v-for="opt in DANMAKU_MODES"
                  :key="opt.value"
                  :data-testid="`danmaku-mode-${opt.value}`"
                  type="button"
                  :aria-pressed="danmakuMode === opt.value"
                  class="flex flex-col items-center gap-1 rounded-md py-2 text-xs font-medium transition"
                  :class="danmakuMode === opt.value
                    ? 'bg-blue-500 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'"
                  @click="setDanmakuMode(opt.value)"
                >
                  <UIcon :name="opt.icon" class="size-4" />
                  <span>{{ opt.label }}</span>
                </button>
              </div>
            </div>
            <div>
              <div class="mb-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">{{ t('video.detail.styleColorLabel') }}</div>
              <div class="grid grid-cols-7 gap-1.5">
                <button
                  v-for="hex in DANMAKU_COLORS"
                  :key="hex"
                  :data-testid="`danmaku-color-${hex.toLowerCase()}`"
                  type="button"
                  :aria-pressed="danmakuColor === hex"
                  :title="hex"
                  class="size-6 rounded-full border transition"
                  :class="danmakuColor === hex
                    ? 'ring-2 ring-blue-500 ring-offset-1 dark:ring-offset-slate-900'
                    : 'border-slate-200 dark:border-slate-700 hover:scale-110'"
                  :style="{ backgroundColor: hex }"
                  @click="setDanmakuColor(hex)"
                />
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- 未登录：直接禁用输入框、按钮变灰，并把占位文案换成"请先登录或注册"——
           对齐 B 站，避免游客打完字才发现发不出去 -->
      <template v-else>
        <div
          data-testid="danmaku-input-guest"
          class="flex min-w-0 flex-1 items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm text-slate-500 ring-1 ring-slate-100 dark:bg-slate-950 dark:text-slate-400 dark:ring-slate-800"
        >
          <span>{{ t('video.detail.danmakuPlaceholderGuestPrefix') }}</span>
          <button
            data-testid="danmaku-input-login-link"
            type="button"
            class="font-semibold text-blue-600 hover:text-blue-500 dark:text-blue-400"
            @click="requestAuth('login')"
          >{{ t('video.detail.loginLink') }}</button>
          <span>{{ t('video.detail.danmakuPlaceholderGuestSuffix') }}</span>
          <button
            data-testid="danmaku-input-register-link"
            type="button"
            class="font-semibold text-blue-600 hover:text-blue-500 dark:text-blue-400"
            @click="requestAuth('register')"
          >{{ t('video.detail.registerLink') }}</button>
        </div>
        <button
          data-testid="danmaku-send-button"
          type="button"
          aria-disabled="true"
          class="cursor-not-allowed rounded-full bg-slate-200 px-5 py-2.5 font-semibold text-slate-400 shadow-sm dark:bg-slate-800 dark:text-slate-500"
          @click="requestAuth('login')"
        >
          {{ t('video.detail.sendGuest') }}
        </button>
      </template>
    </div>
  </section>
</template>

<style>
/*
 * artplayer-plugin-danmuku 自带 CSS:
 *   [data-danmuku-emitter='false'] .apd-emitter { display: none !important; }
 * 我们 emitter:false 让它默认隐藏；在 artplayer 进入真全屏 / 网页全屏时
 * （插件会自动给 .art-video-player 加 .art-fullscreen / .art-fullscreen-web）
 * 强制覆盖回 display: flex，让自带的弹幕发射器只在全屏中出现，
 * 行为对齐 B 站：非全屏走我们底部的独立输入栏，全屏走 artplayer 原生发射器。
 */
.art-video-player.art-fullscreen[data-danmuku-emitter='false'] .apd-emitter,
.art-video-player.art-fullscreen-web[data-danmuku-emitter='false'] .apd-emitter {
  display: flex !important;
}

/*
 * 游客（未登录）模式下，全屏发射器整体置灰 + 输入框禁用 + 鼠标变成 not-allowed。
 * 输入框被 readonly 掉以后用户仍可以聚焦，但敲键盘不会改变文本；提交动作（回车 / 发射按钮）
 * 会触发插件的 beforeEmit 钩子，我们在那里返回 false 拦截弹幕注入并唤起登录对话框。
 * data-guest 属性由 Vue 在游客状态下添加到 artplayer 容器上，见 :data-guest 绑定。
 */
.art-video-player[data-guest='true'] .apd-emitter {
  opacity: 0.55;
}
.art-video-player[data-guest='true'] .apd-emitter input,
.art-video-player[data-guest='true'] .apd-emitter .apd-emitter-input {
  cursor: not-allowed;
}
.art-video-player[data-guest='true'] .apd-emitter .apd-emitter-send {
  cursor: not-allowed;
  pointer-events: auto;
}
</style>
