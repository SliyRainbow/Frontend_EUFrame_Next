<script setup lang="ts">
import LoadErrorState from '../../ui/LoadErrorState.vue'
import type { VideoDanmakuDTO } from '../../../features/content/model/videoDetail'
import {
  useVideoPlayerPanel,
  type VideoPlayerPanelEmit,
  type VideoPlayerPanelProps
} from '../../../composables/content/useVideoPlayerPanel'

const props = withDefaults(defineProps<VideoPlayerPanelProps>(), {
  danmaku: () => [] as VideoDanmakuDTO[],
  watching: null,
  canSendDanmaku: true,
  registrationAllowed: true,
  preview: false,
  maxHeight: ''
})
const emit = defineEmits<VideoPlayerPanelEmit>()

const {
  t,
  artplayerHost,
  playerState,
  retryPlayer,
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
  <section data-testid="video-player-panel" class="video-player-panel overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)]">
    <div data-testid="artplayer-container" class="relative isolate aspect-video w-full overflow-hidden bg-slate-950 text-white" :style="maxHeight ? { maxHeight } : undefined">
      <div ref="artplayerHost" data-testid="artplayer-host" class="absolute inset-0 h-full w-full" :class="playerState === 'ready' ? '' : 'pointer-events-none opacity-0'" />
      <LoadErrorState
        v-if="playerState === 'error'"
        compact
        class="absolute inset-0"
        :message="t('video.detail.loadFailed')"
        retry-test-id="video-player-retry"
        @retry="retryPlayer"
      />
      <div
        v-else-if="playerState === 'loading'"
        data-testid="video-player-skeleton"
        class="absolute inset-0 animate-pulse bg-slate-200 dark:bg-slate-800"
        aria-hidden="true"
      />
    </div>
    <div v-if="!preview" data-testid="danmaku-input-bar" class="danmaku-bar text-sm">
      <div class="danmaku-status">
        <span data-testid="watching-count" class="inline-flex items-center gap-1.5">
          <UIcon name="i-mdi-account-multiple" class="size-4" />
          {{ watching === null ? t('video.detail.watchingUnavailable') : watching + ' ' + t('video.detail.watchingSuffix') }}
        </span>
        <span data-testid="danmaku-count">{{ t('video.detail.danmakuCountPrefix') }} {{ player.danmakuCount }}</span>
      </div>

      <!-- 已登录：B 站风格胶囊输入栏 —— [A | input | 发射] 一体式 -->
      <template v-if="canSendDanmaku">
        <div ref="styleAnchorRef" class="danmaku-surface danmaku-composer relative" :class="!danmakuVisible && 'opacity-60'">
          <!-- 样式触发按钮：内嵌在胶囊左侧 -->
          <button
            data-testid="danmaku-style-toggle"
            type="button"
            :disabled="!danmakuVisible"
            :aria-expanded="stylePanelOpen"
            aria-haspopup="dialog"
            :title="!danmakuVisible ? t('video.detail.styleToggleTitleOff') : t('video.detail.styleToggleTitle', { mode: DANMAKU_MODES.find((m) => m.value === danmakuMode)?.label ?? t('video.detail.modes.scroll') })"
            class="danmaku-style-toggle grid size-11 shrink-0 place-items-center rounded-full transition disabled:pointer-events-none disabled:opacity-50"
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
            class="danmaku-input min-w-0 flex-1 bg-transparent px-2 py-2.5 text-sm outline-none disabled:cursor-not-allowed"
            :aria-label="t('video.detail.danmakuPlaceholder')"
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
            class="danmaku-send"
            @click="submitDanmaku"
          >
            {{ t('video.detail.send') }}
          </button>

          <!-- 样式面板 popover：从胶囊上方带 MD3 动效弹出 -->
          <Transition name="ui-popover">
            <div
              v-if="stylePanelOpen"
              data-testid="danmaku-style-panel"
              data-origin="bottom-start"
              role="dialog"
              class="absolute bottom-full left-0 z-20 mb-2 w-64 space-y-3 rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3"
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
                  class="danmaku-mode flex flex-col items-center gap-1 rounded-md py-2 text-xs font-medium transition"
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
          </Transition>
        </div>
      </template>

      <!-- 游客看到完整的登录引导；发送操作同样进入登录，不提交弹幕。 -->
      <template v-else>
        <div class="danmaku-surface danmaku-composer">
          <div data-testid="danmaku-input-guest" class="danmaku-guest-prompt">
            <span>{{ t('video.detail.danmakuPlaceholderGuestPrefix') }}</span>
            <button
              data-testid="danmaku-input-login-link"
              type="button"
              class="danmaku-auth-link"
              @click="requestAuth('login')"
            >{{ t('video.detail.loginLink') }}</button>
            <span v-if="registrationAllowed">{{ t('video.detail.danmakuPlaceholderGuestSuffix') }}</span>
            <button
              v-if="registrationAllowed"
              data-testid="danmaku-input-register-link"
              type="button"
              class="danmaku-auth-link"
              @click="requestAuth('register')"
            >{{ t('video.detail.registerLink') }}</button>
          </div>
          <button
            data-testid="danmaku-send-button"
            type="button"
            :aria-label="t('video.detail.sendGuestNotice')"
            class="danmaku-send danmaku-send--guest"
            @click="requestAuth('login')"
          >
            {{ t('video.detail.sendGuest') }}
          </button>
        </div>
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
 * 游客（未登录）时全屏发射器整体置灰。
 *
 * 标记加在 artplayer 的播放器元素（.art-video-player）上，即 :data-guest 绑定；样式必须挂在它下面，
 * 不能挂在外层容器上——网页全屏时 artplayer 会把播放器元素挪到 body 里，外层容器不再是它的祖先。
 *
 * 插件真实的类名是 .apd-emitter / .apd-input / .apd-send；输入框本身由 useVideoPlayerPanel
 * 的 applyEmitterGuestState 置为 readonly 并把占位文案换成「请先登录或注册」，这里只管外观。
 */
.art-video-player[data-guest='true'] .apd-emitter {
  opacity: 0.55;
}
.art-video-player[data-guest='true'] .apd-input,
.art-video-player[data-guest='true'] .apd-send {
  cursor: not-allowed;
}
</style>

<style scoped>
.video-player-panel { container: video-player / inline-size; }
.danmaku-bar {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: center;
  gap: 0.75rem 1.25rem;
  padding: 0.875rem 1rem;
  border-top: 1px solid var(--md-sys-color-outline-variant);
  background: var(--md-sys-color-surface-container-low);
}
.danmaku-status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
  white-space: nowrap;
}
.danmaku-composer {
  display: flex;
  align-items: center;
  min-width: 0;
  min-height: 3rem;
  padding: 0.25rem;
  border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: 1.5rem;
  background: var(--md-sys-color-surface-container);
  color: var(--md-sys-color-on-surface);
}
.danmaku-composer:focus-within {
  border-color: var(--md-sys-color-primary);
  box-shadow: 0 0 0 1px var(--md-sys-color-primary);
}
.danmaku-input { background: transparent; color: var(--md-sys-color-on-surface); }
.danmaku-input:focus { outline: none; }
.danmaku-input::placeholder { color: var(--md-sys-color-on-surface-variant); }
.danmaku-guest-prompt {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
  min-width: 0;
  padding: 0.25rem 0.75rem;
  color: var(--md-sys-color-on-surface-variant);
  line-height: 1.5;
}
.danmaku-guest-prompt > * { white-space: nowrap; }
.danmaku-auth-link {
  padding-block: 0.375rem;
  color: var(--md-sys-color-primary);
  font-weight: 600;
}
.danmaku-auth-link:hover { text-decoration: underline; }
.danmaku-send {
  flex-shrink: 0;
  min-width: 4rem;
  min-height: 2.75rem;
  padding: 0.5rem 1rem;
  border-radius: 999px;
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
  font-size: 0.875rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 150ms;
}
.danmaku-send:hover { background: color-mix(in srgb, var(--md-sys-color-on-primary) 8%, var(--md-sys-color-primary)); }
.danmaku-send--guest, .danmaku-send:disabled {
  background: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-on-surface-variant);
}
.danmaku-send--guest:hover { background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); }
.danmaku-send:disabled { cursor: not-allowed; }
.danmaku-style-toggle:hover { background: var(--md-sys-color-surface-container-highest); }
.danmaku-mode { background: var(--md-sys-color-surface-container-high); color: var(--md-sys-color-on-surface-variant); }
.danmaku-mode[aria-pressed="true"] { background: var(--md-sys-color-primary-container); color: var(--md-sys-color-on-primary-container); }
.danmaku-send:focus-visible, .danmaku-auth-link:focus-visible, .danmaku-style-toggle:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}
@container video-player (min-width: 40rem) {
  .danmaku-bar { grid-template-columns: auto minmax(0, 1fr); }
}
</style>
