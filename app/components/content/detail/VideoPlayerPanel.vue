<script setup lang="ts">
import { computed, ref } from 'vue'
import FormErrorAlert from '../../ui/FormErrorAlert.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import type { VideoDanmakuDTO } from '../../../features/content/model/videoDetail'
import {
  useVideoPlayerPanel,
  type VideoPlayerPanelEmit,
  type VideoPlayerPanelProps
} from '../../../composables/content/useVideoPlayerPanel'

const props = withDefaults(defineProps<VideoPlayerPanelProps>(), {
  resourceId: '',
  episodeId: '',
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
  danmakuPreferences,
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
  setShieldModeAllowed,
  submitKeywordFilter,
  removeKeywordFilter,
  submitRegexFilter,
  removeRegexFilter,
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
} = useVideoPlayerPanel(props, emit)

const playerPending = computed(() => playerState.value === 'loading')

const keywordErrorId = 'danmaku-keyword-error'
const regexErrorId = 'danmaku-regex-error'
const keywordErrorSequence = ref(0)
const regexErrorSequence = ref(0)
const keywordErrorMessage = computed(() =>
  keywordError.value ? t(`video.detail.danmakuSettings.errors.${keywordError.value}`) : ''
)
const regexErrorMessage = computed(() =>
  regexError.value ? t(`video.detail.danmakuSettings.errors.${regexError.value}`) : ''
)

function handleSubmitKeywordFilter() {
  submitKeywordFilter()
  if (keywordError.value) {
    keywordErrorSequence.value += 1
  }
}

function handleSubmitRegexFilter() {
  submitRegexFilter()
  if (regexError.value) {
    regexErrorSequence.value += 1
  }
}

defineExpose({
  injectRemoteDanmaku,
  getCurrentTime,
  seek,
  requestAutoplayNext
})
</script>

<template>
  <section data-testid="video-player-panel" class="video-player-panel overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)]">
    <div data-testid="artplayer-container" class="relative isolate aspect-video w-full overflow-hidden bg-[var(--ef-scrim-surface)] text-[var(--ef-on-scrim)]" :style="maxHeight ? { maxHeight } : undefined">
      <div ref="artplayerHost" data-testid="artplayer-host" class="absolute inset-0 h-full w-full" :class="playerState === 'ready' ? '' : 'pointer-events-none opacity-0'" />
      <LoadErrorState
        v-if="playerState === 'error'"
        compact
        :pending="playerPending"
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
      <Transition name="resume-pill">
        <div
          v-if="!preview && playerState === 'ready' && resumeNotice"
          data-testid="video-resume-banner"
          role="status"
          aria-live="polite"
          class="resume-pill absolute bottom-14 left-3 z-20 inline-flex max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-full border border-white/15 bg-[var(--ef-scrim-overlay)] px-3 py-1.5 text-xs text-[var(--ef-on-scrim)] shadow-lg backdrop-blur-md"
        >
          <span data-testid="video-resume-notice-text" class="truncate tabular-nums">
            {{ t('video.detail.resume.notice', { time: resumeNotice.formattedTime }) }}
          </span>
          <button
            data-testid="video-resume-restart"
            type="button"
            class="resume-pill-action shrink-0 rounded-full px-2 py-0.5 font-semibold text-sky-300 transition hover:bg-white/10 hover:text-sky-200"
            @click="restartFromBeginning"
          >
            {{ t('video.detail.resume.restart') }}
          </button>
          <button
            data-testid="video-resume-dismiss"
            type="button"
            :aria-label="t('video.detail.resume.dismiss')"
            class="resume-pill-dismiss inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[var(--ef-on-scrim-muted)] transition hover:bg-white/10 hover:text-[var(--ef-on-scrim)]"
            @click="dismissResumeNotice"
          >
            &times;
          </button>
        </div>
      </Transition>
    </div>
    <div v-if="!preview" data-testid="danmaku-input-bar" class="danmaku-bar text-sm">
      <div class="danmaku-status">
        <span data-testid="watching-count" class="inline-flex items-center gap-1.5">
          <UIcon name="i-mdi-account-multiple" class="size-4" />
          {{ watching === null ? t('video.detail.watchingUnavailable') : watching + ' ' + t('video.detail.watchingSuffix') }}
        </span>
        <span data-testid="danmaku-count">{{ t('video.detail.danmakuCountPrefix') }} {{ player.danmakuCount }}</span>
        <div ref="settingsAnchorRef" class="relative">
          <button
            ref="settingsToggleRef"
            data-testid="danmaku-settings-toggle"
            type="button"
            :aria-expanded="settingsPanelOpen"
            aria-haspopup="dialog"
            :title="t('video.detail.danmakuSettings.title')"
            :aria-label="t('video.detail.danmakuSettings.title')"
            class="danmaku-settings-toggle inline-flex size-9 items-center justify-center rounded-full transition"
            @click="toggleSettingsPanel"
          >
            <UIcon name="i-lucide-sliders-horizontal" class="size-4" />
          </button>

          <Transition name="ui-popover">
            <div
              v-if="settingsPanelOpen"
              ref="settingsPanelRef"
              data-testid="danmaku-settings-panel"
              data-origin="bottom-start"
              role="dialog"
              tabindex="-1"
              :aria-label="t('video.detail.danmakuSettings.title')"
              class="danmaku-settings-panel absolute bottom-full left-0 z-30 mb-2 max-h-96 w-80 space-y-4 overflow-y-auto rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3.5 text-left whitespace-normal text-[var(--md-sys-color-on-surface)] shadow-md focus:outline-none"
              @keydown="handleSettingsPanelKeydown"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-bold">{{ t('video.detail.danmakuSettings.title') }}</span>
                <button
                  data-testid="danmaku-settings-reset"
                  type="button"
                  class="text-xs font-medium text-[var(--md-sys-color-primary)] hover:underline"
                  @click.stop="resetDanmakuSettings"
                >
                  {{ t('video.detail.danmakuSettings.reset') }}
                </button>
              </div>

              <!-- 屏蔽模式 -->
              <div class="space-y-1.5">
                <div class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('video.detail.danmakuSettings.shieldModes') }}
                </div>
                <div class="grid grid-cols-3 gap-1.5">
                  <button
                    v-for="opt in DANMAKU_MODES"
                    :key="`shield-${opt.value}`"
                    :data-testid="`danmaku-shield-mode-${opt.value}`"
                    type="button"
                    :aria-pressed="opt.value === 0 ? danmakuPreferences.shield.allowScroll : opt.value === 1 ? danmakuPreferences.shield.allowTop : danmakuPreferences.shield.allowBottom"
                    class="danmaku-mode flex flex-col items-center gap-1 rounded-md py-1.5 text-xs font-medium transition"
                    @click.stop="setShieldModeAllowed(opt.value, !(opt.value === 0 ? danmakuPreferences.shield.allowScroll : opt.value === 1 ? danmakuPreferences.shield.allowTop : danmakuPreferences.shield.allowBottom))"
                  >
                    <UIcon :name="opt.icon" class="size-3.5" />
                    <span>{{ opt.label }}</span>
                  </button>
                </div>
              </div>

              <!-- 关键词屏蔽 -->
              <div class="space-y-1.5">
                <label for="danmaku-keyword-input" class="block text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('video.detail.danmakuSettings.keywordsLabel') }}
                </label>
                <div class="flex gap-1.5">
                  <input
                    id="danmaku-keyword-input"
                    v-model="keywordDraft"
                    data-testid="danmaku-keyword-input"
                    type="text"
                    :aria-invalid="keywordError ? 'true' : undefined"
                    :aria-describedby="keywordError ? keywordErrorId : undefined"
                    class="danmaku-settings-input ui-focus-ring min-w-0 flex-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-2.5 py-1.5 text-xs"
                    :placeholder="t('video.detail.danmakuSettings.keywordsPlaceholder')"
                    @keyup.enter="handleSubmitKeywordFilter"
                  >
                  <button
                    data-testid="danmaku-keyword-add"
                    type="button"
                    class="danmaku-settings-add shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition"
                    @click.stop="handleSubmitKeywordFilter"
                  >
                    {{ t('video.detail.danmakuSettings.add') }}
                  </button>
                </div>
                <FormErrorAlert
                  :id="keywordErrorId"
                  :message="keywordErrorMessage"
                  :announcement-key="keywordErrorSequence"
                  variant="inline"
                  :test-id="keywordError ? 'danmaku-keyword-error' : undefined"
                  :class="keywordError ? '!text-xs' : undefined"
                />
                <div v-if="danmakuPreferences.shield.keywords.length > 0" class="flex flex-wrap gap-1">
                  <span
                    v-for="keyword in danmakuPreferences.shield.keywords"
                    :key="keyword"
                    data-testid="danmaku-keyword-chip"
                    class="inline-flex items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2 py-0.5 text-xs"
                  >
                    <span class="max-w-36 truncate">{{ keyword }}</span>
                    <button
                      type="button"
                      :aria-label="t('video.detail.danmakuSettings.removeRule', { rule: keyword })"
                      class="text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]"
                      @click.stop="removeKeywordFilter(keyword)"
                    >
                      &times;
                    </button>
                  </span>
                </div>
              </div>

              <!-- 正则屏蔽 -->
              <div class="space-y-1.5">
                <label for="danmaku-regex-input" class="block text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('video.detail.danmakuSettings.regexLabel') }}
                </label>
                <div class="flex gap-1.5">
                  <input
                    id="danmaku-regex-input"
                    v-model="regexDraft"
                    data-testid="danmaku-regex-input"
                    type="text"
                    :aria-invalid="regexError ? 'true' : undefined"
                    :aria-describedby="regexError ? regexErrorId : undefined"
                    class="danmaku-settings-input ui-focus-ring min-w-0 flex-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-2.5 py-1.5 font-mono text-xs"
                    :placeholder="t('video.detail.danmakuSettings.regexPlaceholder')"
                    @keyup.enter="handleSubmitRegexFilter"
                  >
                  <button
                    data-testid="danmaku-regex-add"
                    type="button"
                    class="danmaku-settings-add shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition"
                    @click.stop="handleSubmitRegexFilter"
                  >
                    {{ t('video.detail.danmakuSettings.add') }}
                  </button>
                </div>
                <FormErrorAlert
                  :id="regexErrorId"
                  :message="regexErrorMessage"
                  :announcement-key="regexErrorSequence"
                  variant="inline"
                  :test-id="regexError ? 'danmaku-regex-error' : undefined"
                  :class="regexError ? '!text-xs' : undefined"
                />
                <div v-if="danmakuPreferences.shield.regexes.length > 0" class="flex flex-wrap gap-1">
                  <span
                    v-for="pattern in danmakuPreferences.shield.regexes"
                    :key="pattern"
                    data-testid="danmaku-regex-chip"
                    class="inline-flex items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2 py-0.5 font-mono text-xs"
                  >
                    <span class="max-w-36 truncate">{{ pattern }}</span>
                    <button
                      type="button"
                      :aria-label="t('video.detail.danmakuSettings.removeRule', { rule: pattern })"
                      class="text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]"
                      @click.stop="removeRegexFilter(pattern)"
                    >
                      &times;
                    </button>
                  </span>
                </div>
              </div>

              <!-- 显示设置 -->
              <div class="space-y-2.5 border-t border-[var(--md-sys-color-outline-variant)] pt-3">
                <div class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('video.detail.danmakuSettings.displayLabel') }}
                </div>

                <label class="block space-y-1">
                  <div class="flex justify-between text-xs">
                    <span>{{ t('video.detail.danmakuSettings.opacity') }}</span>
                    <span class="tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ Math.round(danmakuPreferences.display.opacity * 100) }}%</span>
                  </div>
                  <input
                    data-testid="danmaku-opacity-slider"
                    type="range"
                    :min="DANMAKU_OPACITY_RANGE.min"
                    :max="DANMAKU_OPACITY_RANGE.max"
                    :step="DANMAKU_OPACITY_RANGE.step"
                    :value="danmakuPreferences.display.opacity"
                    class="w-full accent-[var(--md-sys-color-primary)]"
                    @input="setDanmakuOpacity(Number(($event.target as HTMLInputElement).value))"
                    @change="flushDanmakuPreferences"
                  >
                </label>

                <label class="block space-y-1">
                  <div class="flex justify-between text-xs">
                    <span>{{ t('video.detail.danmakuSettings.speed') }}</span>
                    <span class="tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ danmakuPreferences.display.speed }}s</span>
                  </div>
                  <input
                    data-testid="danmaku-speed-slider"
                    type="range"
                    :min="DANMAKU_SPEED_RANGE.min"
                    :max="DANMAKU_SPEED_RANGE.max"
                    :step="DANMAKU_SPEED_RANGE.step"
                    :value="danmakuPreferences.display.speed"
                    class="w-full accent-[var(--md-sys-color-primary)]"
                    @input="setDanmakuSpeed(Number(($event.target as HTMLInputElement).value))"
                    @change="flushDanmakuPreferences"
                  >
                </label>

                <label class="block space-y-1">
                  <div class="flex justify-between text-xs">
                    <span>{{ t('video.detail.danmakuSettings.fontSize') }}</span>
                    <span class="tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ danmakuPreferences.display.fontSize }}px</span>
                  </div>
                  <input
                    data-testid="danmaku-fontsize-slider"
                    type="range"
                    :min="DANMAKU_FONT_SIZE_RANGE.min"
                    :max="DANMAKU_FONT_SIZE_RANGE.max"
                    :step="DANMAKU_FONT_SIZE_RANGE.step"
                    :value="danmakuPreferences.display.fontSize"
                    class="w-full accent-[var(--md-sys-color-primary)]"
                    @input="setDanmakuFontSize(Number(($event.target as HTMLInputElement).value))"
                    @change="flushDanmakuPreferences"
                  >
                </label>

                <div class="space-y-1">
                  <div class="text-xs">
                    {{ t('video.detail.danmakuSettings.displayArea') }}
                  </div>
                  <div class="grid grid-cols-4 gap-1">
                    <button
                      v-for="area in DANMAKU_DISPLAY_AREA_OPTIONS"
                      :key="area"
                      :data-testid="`danmaku-area-${area}`"
                      type="button"
                      :aria-pressed="danmakuPreferences.display.displayArea === area"
                      class="danmaku-mode rounded-md py-1 text-xs font-medium transition"
                      @click.stop="setDanmakuDisplayArea(area)"
                    >
                      {{ area }}%
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </Transition>
        </div>
      </div>

      <!-- 已登录：B 站风格胶囊输入栏 —— [A | input | 发射] 一体式 -->
      <template v-if="canSendDanmaku">
        <div ref="styleAnchorRef" class="danmaku-surface danmaku-composer relative" :class="!danmakuVisible && 'opacity-60'">
          <!-- 样式触发按钮：内嵌在胶囊左侧 -->
          <button
            ref="styleToggleRef"
            data-testid="danmaku-style-toggle"
            type="button"
            :disabled="!danmakuVisible"
            :aria-expanded="stylePanelOpen"
            aria-haspopup="dialog"
            :title="!danmakuVisible ? t('video.detail.styleToggleTitleOff') : t('video.detail.styleToggleTitle', { mode: DANMAKU_MODES.find((m) => m.value === danmakuMode)?.label ?? t('video.detail.modes.scroll') })"
            :aria-label="!danmakuVisible ? t('video.detail.styleToggleTitleOff') : t('video.detail.styleToggleTitle', { mode: DANMAKU_MODES.find((m) => m.value === danmakuMode)?.label ?? t('video.detail.modes.scroll') })"
            class="danmaku-style-toggle grid size-11 shrink-0 place-items-center rounded-full transition disabled:pointer-events-none disabled:opacity-50"
            :style="{ color: danmakuColor === '#FFFFFF' ? undefined : danmakuColor }"
            @click="toggleStylePanel"
          >
            <UIcon name="i-lucide-baseline" class="size-4" aria-hidden="true" />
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
              ref="stylePanelRef"
              data-testid="danmaku-style-panel"
              data-origin="bottom-start"
              role="dialog"
              tabindex="-1"
              :aria-label="t('video.detail.stylePanelTitle')"
              class="absolute bottom-full left-0 z-20 mb-2 w-64 space-y-3 rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-3 focus:outline-none"
              @keydown="handleStylePanelKeydown"
            >
              <div>
                <div class="mb-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {{ t('video.detail.styleModeLabel') }}
                </div>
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
                <div class="mb-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {{ t('video.detail.styleColorLabel') }}
                </div>
                <div class="grid grid-cols-7 gap-1.5">
                  <button
                    v-for="hex in DANMAKU_COLORS"
                    :key="hex"
                    :data-testid="`danmaku-color-${hex.toLowerCase()}`"
                    type="button"
                    :aria-pressed="danmakuColor === hex"
                    :aria-label="hex"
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
            >
              {{ t('video.detail.loginLink') }}
            </button>
            <span v-if="registrationAllowed">{{ t('video.detail.danmakuPlaceholderGuestSuffix') }}</span>
            <button
              v-if="registrationAllowed"
              data-testid="danmaku-input-register-link"
              type="button"
              class="danmaku-auth-link"
              @click="requestAuth('register')"
            >
              {{ t('video.detail.registerLink') }}
            </button>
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
.danmaku-style-toggle:hover, .danmaku-settings-toggle:hover { background: var(--md-sys-color-surface-container-highest); }
.danmaku-settings-toggle[aria-expanded="true"] {
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
}
.danmaku-settings-input:focus { border-color: var(--md-sys-color-primary); }
.danmaku-settings-add {
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
}
.danmaku-settings-add:hover {
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
}
.danmaku-mode { background: var(--md-sys-color-surface-container-high); color: var(--md-sys-color-on-surface-variant); }
.danmaku-mode[aria-pressed="true"] { background: var(--md-sys-color-primary-container); color: var(--md-sys-color-on-primary-container); }
.danmaku-send:focus-visible, .danmaku-auth-link:focus-visible, .danmaku-style-toggle:focus-visible, .danmaku-settings-toggle:focus-visible, .resume-pill-action:focus-visible, .resume-pill-dismiss:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}
.resume-pill-enter-active, .resume-pill-leave-active {
  transition: opacity 180ms ease, transform 180ms ease;
}
.resume-pill-enter-from, .resume-pill-leave-to {
  opacity: 0;
  transform: translateY(6px);
}
@media (prefers-reduced-motion: reduce) {
  .resume-pill-enter-active, .resume-pill-leave-active {
    transition: none;
  }
}
@container video-player (min-width: 40rem) {
  .danmaku-bar { grid-template-columns: auto minmax(0, 1fr); }
}
</style>
