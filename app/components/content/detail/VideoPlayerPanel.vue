<script setup lang="ts">
import type { VideoDanmakuDTO } from '../../../features/content/model/video-detail'
import {
  useVideoPlayerPanel,
  type VideoPlayerPanelEmit,
  type VideoPlayerPanelProps
} from '../../../composables/content/useVideoPlayerPanel'

const props = withDefaults(defineProps<VideoPlayerPanelProps>(), {
  danmaku: () => [] as VideoDanmakuDTO[],
  watching: 0,
  canSendDanmaku: true,
  registrationAllowed: true
})
const emit = defineEmits<VideoPlayerPanelEmit>()

const {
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
} = useVideoPlayerPanel(props, emit)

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
            v-if="registrationAllowed"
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
