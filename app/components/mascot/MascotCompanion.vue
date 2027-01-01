<script setup lang="ts">
/**
 * 全站看板娘「溯光」（SG1 Live2D）左侧导航栏扒边探头伴随舞台。
 *
 * 设计准则：
 * - 默认收起为「小猫吸附侧栏探头」形态：贴附于左侧导航栏右边界，收起手持木牌与握牌双爪，仅向右歪头（`+30°`）探出小脑袋、犄角、紫发辫与灵动视线；
 * - 零延迟侧栏跟随：外层锚点直接绑定 `left: var(--sidebar-width)` 且不对 `left` 叠加二次过渡，与 `.app-shell` 的 `--sidebar-width` 插值同帧同步；展开态水平位移由内部容器 `transform` 独立完成；
 * - 紧凑相机裁切消除原始模型四周冗余透明留白，台词气泡与问答浮窗均采用绝对定位脱离文档流，弹出或消失全程角色零位移。
 */
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from '#imports'
import { loadMascotAssets } from '../../features/mascot/engine/assets'
import { MascotBehaviorController } from '../../features/mascot/engine/behavior'
import { CubismCoreModel, loadCubismCore, loadCubismPlayback } from '../../features/mascot/engine/cubismCore'
import { quantizeMascotSignProgress } from '../../features/mascot/engine/surface'
import type { LoadedMascotAssets, MascotGesture, MascotPhase, MascotSignValue } from '../../features/mascot/engine/types'
import { MascotWebGLRenderer } from '../../features/mascot/engine/webglRenderer'
import { useMascotCompanion } from '../../composables/mascot/useMascotCompanion'
import { useMascotPointerTracking } from '../../composables/mascot/useMascotPointerTracking'

const MascotAssistantPopover = defineAsyncComponent(() => import('./MascotAssistantPopover.vue'))

const MANIFEST_URL = '/mascot/model/manifest.json'
const FALLBACK_IMAGE_URL = '/mascot/model/fallback.png'
const EXPANDED_ACTIVE_FPS = 45
const EXPANDED_IDLE_FPS = 18
const PEEKING_ACTIVE_FPS = 30
const PEEKING_IDLE_FPS = 12
const IDLE_AFTER_MS = 3000

const { t } = useI18n()
const rootEl = ref<HTMLElement | null>(null)
const stageEl = ref<HTMLElement | null>(null)
const canvasEl = ref<HTMLCanvasElement | null>(null)
const askToggleEl = ref<HTMLButtonElement | null>(null)
const phase = ref<MascotPhase>('idle')
const signFocused = ref(false)
const peekHovered = ref(false)
const characterStyle = shallowRef<Record<string, string> | null>(null)
const signStyle = shallowRef<Record<string, string> | null>(null)

let loadedAssets: LoadedMascotAssets | null = null
let coreModel: CubismCoreModel | null = null
let renderer: MascotWebGLRenderer | null = null
let behavior: MascotBehaviorController | null = null
let loadAbort: AbortController | null = null
let rafId = 0
let resizeFrame = 0
let idleTimer: ReturnType<typeof setTimeout> | null = null
let lastFrameTime = 0
let physicsAccumulator = 0
let lastRenderAt = 0
let lastInteractedAt = 0
let signAlpha = 0
let peekHoverAmount = 0
let lastSignKey = ''
let signDirty = false
let disposed = false

const companion = useMascotCompanion({
  onSpeak(text, gesture) {
    lastInteractedAt = performance.now()
    behavior?.say(text)
    if (gesture) behavior?.gesture(gesture as MascotGesture)
    wakeLoop()
  }
})

const pointerTracking = useMascotPointerTracking({
  stageEl,
  enabled: () => phase.value === 'ready' && !companion.workspaceHidden.value,
  peeking: () => companion.collapsed.value,
  invalidateOnSidebarTransition: true,
  onTarget(target) {
    if (!behavior) return
    behavior.target = target
    lastInteractedAt = performance.now()
    wakeLoop()
  },
  onLeave() {
    if (behavior) behavior.target = { x: 0, y: 0 }
  }
})
const reducedMotion = pointerTracking.reducedMotion

const signLabel = computed(() => `${companion.signState.value.title} · ${companion.signState.value.subtitle}`)
const assistantVisible = computed(() => !companion.collapsed.value && companion.assistantOpen.value)
const assistantMounted = ref(false)

function shouldAnimate(): boolean {
  return (
    !disposed
    && phase.value === 'ready'
    && !companion.workspaceHidden.value
    && typeof document !== 'undefined'
    && !document.hidden
  )
}

function currentTargetFps(): number {
  const targetSignAlpha = companion.collapsed.value ? 0 : 1
  const targetHover = companion.collapsed.value && peekHovered.value ? 1 : 0
  if (Math.abs(signAlpha - targetSignAlpha) > 0.01 || Math.abs(peekHoverAmount - targetHover) > 0.01) {
    return EXPANDED_ACTIVE_FPS
  }
  const idle = !behavior?.isBusy && (performance.now() - lastInteractedAt >= IDLE_AFTER_MS)
  if (companion.collapsed.value) {
    return idle ? PEEKING_IDLE_FPS : PEEKING_ACTIVE_FPS
  }
  return idle ? EXPANDED_IDLE_FPS : EXPANDED_ACTIVE_FPS
}

function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  if (idleTimer) {
    clearTimeout(idleTimer)
    idleTimer = null
  }
  lastFrameTime = 0
  physicsAccumulator = 0
  lastRenderAt = 0
}

let lastCharBox: [number, number, number, number] | null = null
let lastSignBox: [number, number, number, number] | null = null

function boxUnchanged(prev: [number, number, number, number] | null, next: [number, number, number, number]): boolean {
  return Boolean(
    prev
    && Math.abs(prev[0] - next[0]) < 2
    && Math.abs(prev[1] - next[1]) < 2
    && Math.abs(prev[2] - next[2]) < 2
    && Math.abs(prev[3] - next[3]) < 2
  )
}

function syncHitAreas() {
  if (!renderer || phase.value !== 'ready') {
    if (characterStyle.value !== null) characterStyle.value = null
    if (signStyle.value !== null) signStyle.value = null
    lastCharBox = null
    lastSignBox = null
    return
  }
  const charHit = renderer.characterBounds()
  if (charHit && charHit.width > 4 && charHit.height > 4) {
    const nextCharBox: [number, number, number, number] = [
      Math.round(charHit.x),
      Math.round(charHit.y),
      Math.round(charHit.width),
      Math.round(charHit.height)
    ]
    if (!boxUnchanged(lastCharBox, nextCharBox)) {
      lastCharBox = nextCharBox
      characterStyle.value = {
        left: `${nextCharBox[0]}px`,
        top: `${nextCharBox[1]}px`,
        width: `${nextCharBox[2]}px`,
        height: `${nextCharBox[3]}px`,
        clipPath: `polygon(${charHit.hull.map(([px, py]) => `${Math.round(((px - charHit.x) / charHit.width) * 100)}% ${Math.round(((py - charHit.y) / charHit.height) * 100)}%`).join(',')})`
      }
    }
  } else if (characterStyle.value !== null) {
    characterStyle.value = null
    lastCharBox = null
  }

  const signHit = companion.collapsed.value ? null : renderer.signBounds()
  if (signHit && signHit.width > 4 && signHit.height > 4) {
    const nextSignBox: [number, number, number, number] = [
      Math.round(signHit.x),
      Math.round(signHit.y),
      Math.round(signHit.width),
      Math.round(signHit.height)
    ]
    if (!boxUnchanged(lastSignBox, nextSignBox)) {
      lastSignBox = nextSignBox
      signStyle.value = {
        left: `${nextSignBox[0]}px`,
        top: `${nextSignBox[1]}px`,
        width: `${nextSignBox[2]}px`,
        height: `${nextSignBox[3]}px`,
        clipPath: `polygon(${signHit.quad.map(([px, py]) => `${Math.round(((px - signHit.x) / signHit.width) * 100)}% ${Math.round(((py - signHit.y) / signHit.height) * 100)}%`).join(',')})`
      }
    }
  } else if (signStyle.value !== null) {
    signStyle.value = null
    lastSignBox = null
  }
}

function syncRendererSize() {
  if (!renderer || !stageEl.value) return
  const width = stageEl.value.clientWidth || stageEl.value.getBoundingClientRect().width
  const height = stageEl.value.clientHeight || stageEl.value.getBoundingClientRect().height
  if (width > 0 && height > 0) {
    renderer.resize(width, height, Math.min(window.devicePixelRatio || 1, 2))
  }
}

function serializeSignState(value: MascotSignValue, focused: boolean): string {
  return JSON.stringify([
    value.title,
    value.subtitle,
    value.action,
    quantizeMascotSignProgress(value.progress),
    focused
  ])
}

function syncRendererSign(): boolean {
  if (!renderer) return false
  const focused = signFocused.value && !companion.collapsed.value
  const nextKey = serializeSignState(companion.signState.value, focused)
  if (nextKey === lastSignKey) return false
  lastSignKey = nextKey
  renderer.setSign(companion.signState.value, focused)
  signDirty = true
  return true
}

function drawSingleFrame() {
  if (!renderer || !behavior) return
  renderer.setSignAlpha(signAlpha)
  renderer.setPeekHover(peekHoverAmount)
  syncRendererSign()
  signDirty = false
  renderer.render(behavior.values)
  syncHitAreas()
}

function scheduleNextTick() {
  if (!shouldAnimate()) return
  const fps = currentTargetFps()
  const delay = 1000 / fps - (performance.now() - lastRenderAt)
  if (fps < 35 && delay > 2) {
    idleTimer = setTimeout(() => {
      idleTimer = null
      if (shouldAnimate()) rafId = requestAnimationFrame(runFrame)
    }, delay)
  } else {
    rafId = requestAnimationFrame(runFrame)
  }
}

function runFrame(now: number) {
  rafId = 0
  if (!shouldAnimate() || !renderer || !behavior) return
  const reduced = reducedMotion.value
  const targetSignAlpha = companion.collapsed.value ? 0 : 1
  const targetHover = companion.collapsed.value && peekHovered.value ? 1 : 0

  if (reduced) {
    signAlpha = targetSignAlpha
    peekHoverAmount = targetHover
    try {
      behavior.step(1 / 60, {
        tracking: false,
        trackingStrength: 1,
        physicsScale: 1,
        reducedMotion: true,
        curious: false
      })
      drawSingleFrame()
      lastRenderAt = now
    } catch {
      phase.value = 'fallback'
      stopLoop()
    }
    return
  }

  const dt = lastFrameTime ? Math.min(0.12, (now - lastFrameTime) / 1000) : 1 / 60
  lastFrameTime = now
  physicsAccumulator += dt

  signAlpha += (targetSignAlpha - signAlpha) * Math.min(1, dt * 12)
  if (Math.abs(targetSignAlpha - signAlpha) < 0.008) signAlpha = targetSignAlpha
  peekHoverAmount += (targetHover - peekHoverAmount) * Math.min(1, dt * 11)
  if (Math.abs(targetHover - peekHoverAmount) < 0.008) peekHoverAmount = targetHover

  try {
    while (physicsAccumulator >= 1 / 60) {
      behavior.step(1 / 60, {
        tracking: true,
        trackingStrength: 1,
        physicsScale: 1,
        reducedMotion: false,
        curious: companion.collapsed.value && peekHovered.value
      })
      physicsAccumulator -= 1 / 60
    }
    const fps = currentTargetFps()
    if (signDirty || !lastRenderAt || now - lastRenderAt >= 1000 / fps - 1) {
      drawSingleFrame()
      lastRenderAt = now
    }
    scheduleNextTick()
  } catch {
    phase.value = 'fallback'
    stopLoop()
  }
}

function wakeLoop() {
  if (!shouldAnimate()) return
  if (idleTimer) {
    clearTimeout(idleTimer)
    idleTimer = null
  }
  if (!rafId) rafId = requestAnimationFrame(runFrame)
}

async function ensureModelLoaded() {
  if (disposed || phase.value === 'loading' || phase.value === 'ready') return
  await nextTick()
  const canvas = canvasEl.value
  if (!canvas || disposed) return

  phase.value = 'loading'
  loadAbort?.abort()
  const abort = new AbortController()
  loadAbort = abort

  try {
    const quality = window.matchMedia('(max-width: 768px)').matches ? 'low' : 'high'
    const [core, PlaybackCtor, assets] = await Promise.all([
      loadCubismCore('/mascot/vendor/'),
      loadCubismPlayback('/mascot/vendor/'),
      loadMascotAssets(new URL(MANIFEST_URL, window.location.origin).href, { signal: abort.signal, quality })
    ])
    if (disposed || abort.signal.aborted) {
      assets.release()
      return
    }

    const createdModel = new CubismCoreModel(core, assets.moc, assets.manifest.bounds)
    const createdRenderer = new MascotWebGLRenderer(canvas, createdModel, assets.images, assets.manifest.surfaces)
    const playback = new PlaybackCtor({
      parameters: createdModel.parameters,
      motion: assets.motion,
      physics: assets.physics
    })
    const createdBehavior = new MascotBehaviorController(playback, createdModel.parameters)
    const reduced = reducedMotion.value
    for (let warm = 0; warm < 24; warm++) {
      createdBehavior.step(1 / 60, { reducedMotion: reduced })
    }

    loadedAssets = assets
    coreModel = createdModel
    renderer = createdRenderer
    behavior = createdBehavior
    signAlpha = companion.collapsed.value ? 0 : 1
    lastSignKey = ''
    signDirty = false
    phase.value = 'ready'
    lastInteractedAt = performance.now()

    await nextTick()
    syncRendererSize()
    drawSingleFrame()
    if (!reducedMotion.value) {
      wakeLoop()
    }
  } catch {
    if (!disposed && !abort.signal.aborted) {
      phase.value = 'fallback'
    }
  }
}

function setPeekHovered(hovered: boolean) {
  peekHovered.value = hovered
  lastInteractedAt = performance.now()
  wakeLoop()
}

function handleExpandFromPeek() {
  peekHovered.value = false
  companion.setCollapsed(false)
  lastInteractedAt = performance.now()
  behavior?.gesture('greet')
  wakeLoop()
}

function handleCollapseToPeek() {
  signFocused.value = false
  companion.setCollapsed(true)
  lastInteractedAt = performance.now()
  wakeLoop()
}

function handleWindowPointerDown(event: PointerEvent) {
  if (!companion.assistantOpen.value || !rootEl.value) return
  if (!event.composedPath().includes(rootEl.value)) {
    companion.assistantOpen.value = false
  }
}

function handleWindowKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && companion.assistantOpen.value && !event.isComposing && !event.defaultPrevented) {
    event.preventDefault()
    companion.assistantOpen.value = false
  }
}

function cancelScheduledResize() {
  if (resizeFrame) {
    cancelAnimationFrame(resizeFrame)
    resizeFrame = 0
  }
}

function handleWindowResize() {
  if (disposed || resizeFrame) return
  let ranSynchronously = false
  const frameId = requestAnimationFrame(() => {
    ranSynchronously = true
    resizeFrame = 0
    if (disposed) return
    syncRendererSize()
    if (phase.value === 'ready') drawSingleFrame()
  })
  if (!ranSynchronously) {
    resizeFrame = frameId
  }
}

function handleVisibilityChange() {
  if (document.hidden) {
    behavior?.stop()
    stopLoop()
  } else {
    wakeLoop()
  }
}

watch([() => companion.signState.value, signFocused, () => companion.collapsed.value], () => {
  if (phase.value === 'ready' && syncRendererSign()) {
    wakeLoop()
  }
})

watch(() => companion.collapsed.value, () => {
  lastInteractedAt = performance.now()
  nextTick(() => {
    syncRendererSize()
    if (!reducedMotion.value) {
      drawSingleFrame()
    }
    wakeLoop()
  })
})

watch(() => companion.workspaceHidden.value, (isHidden) => {
  if (isHidden) {
    stopLoop()
  } else if (phase.value === 'idle') {
    void ensureModelLoaded()
  } else {
    nextTick(() => {
      pointerTracking.invalidateRect()
      syncRendererSize()
      if (!reducedMotion.value) {
        drawSingleFrame()
      }
      wakeLoop()
    })
  }
})

watch(assistantVisible, (open) => {
  if (open) {
    assistantMounted.value = true
  }
}, { immediate: true })

watch(reducedMotion, (reduced) => {
  if (phase.value !== 'ready') return
  if (reduced) {
    stopLoop()
  }
  wakeLoop()
})

onMounted(() => {
  window.addEventListener('pointerdown', handleWindowPointerDown, { passive: true })
  window.addEventListener('keydown', handleWindowKeydown)
  window.addEventListener('resize', handleWindowResize, { passive: true })
  document.addEventListener('visibilitychange', handleVisibilityChange)

  if (!companion.workspaceHidden.value) {
    const idleRun = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 180))
    idleRun(() => {
      if (!disposed && !companion.workspaceHidden.value) {
        void ensureModelLoaded()
      }
    })
  }
})

onBeforeUnmount(() => {
  disposed = true
  lastSignKey = ''
  signDirty = false
  stopLoop()
  cancelScheduledResize()
  loadAbort?.abort()
  window.removeEventListener('pointerdown', handleWindowPointerDown)
  window.removeEventListener('keydown', handleWindowKeydown)
  window.removeEventListener('resize', handleWindowResize)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  renderer?.dispose(true)
  renderer = null
  coreModel?.dispose()
  coreModel = null
  loadedAssets?.release()
  loadedAssets = null
  behavior = null
})
</script>

<template>
  <aside
    v-show="!companion.workspaceHidden.value"
    ref="rootEl"
    data-testid="mascot-companion"
    class="mascot-dock"
    :class="{
      'is-ready': phase === 'ready' || phase === 'fallback',
      'is-peeking': companion.collapsed.value,
      'is-expanded': !companion.collapsed.value
    }"
    :aria-label="t('mascot.region', { name: companion.mascotName.value })"
  >
    <div class="mascot-dock__stage-wrap">
      <!-- 绝对定位在舞台正上方，完全脱离文档流：气泡弹出或消失绝不挤压角色位置 -->
      <Transition name="mascot-bubble">
        <div
          v-if="!companion.collapsed.value && companion.bubbleText.value && !companion.assistantOpen.value"
          data-testid="mascot-speech-bubble"
          role="status"
          aria-live="polite"
          class="mascot-dock__bubble"
        >
          {{ companion.bubbleText.value }}
        </div>
      </Transition>

      <!-- 扒边探头态悬停轻提示气泡 -->
      <span v-if="companion.collapsed.value" class="mascot-dock__peek-hint" aria-hidden="true">
        {{ t('mascot.recall', { name: companion.mascotName.value }) }}
      </span>

      <div class="mascot-dock__popover-slot">
        <MascotAssistantPopover
          v-if="assistantMounted"
          :open="assistantVisible"
          :busy="companion.assistantBusy.value"
          :exchange="companion.exchange.value"
          :mascot-name="companion.mascotName.value"
          :site-name="companion.siteName.value"
          :return-focus-to="askToggleEl"
          @close="companion.assistantOpen.value = false"
          @clear="companion.clearAssistant"
          @submit="companion.submitQuestion"
          @chip="companion.handleQuickChip"
          @navigate="companion.navigateFromAssistant"
        />
      </div>

      <div ref="stageEl" data-testid="mascot-stage" class="mascot-dock__stage">
        <div v-show="phase === 'fallback'" class="mascot-dock__fallback-frame">
          <img
            :src="FALLBACK_IMAGE_URL"
            :alt="t('mascot.region', { name: companion.mascotName.value })"
            decoding="async"
            class="mascot-dock__fallback"
          >
        </div>

        <canvas
          v-show="phase === 'ready'"
          ref="canvasEl"
          data-testid="mascot-canvas"
          aria-hidden="true"
          class="mascot-dock__canvas"
        />

        <!-- 收起态沿可见模型轮廓接收点击，透明区域保留下层页面的交互。 -->
        <button
          v-if="companion.collapsed.value && (characterStyle || phase === 'fallback')"
          type="button"
          data-testid="mascot-recall-button"
          class="mascot-dock__peek-hit"
          :style="phase === 'ready' ? characterStyle : undefined"
          :aria-label="t('mascot.recall', { name: companion.mascotName.value })"
          :title="t('mascot.recall', { name: companion.mascotName.value })"
          @pointerenter="setPeekHovered(true)"
          @pointerleave="setPeekHovered(false)"
          @focus="setPeekHovered(true)"
          @blur="setPeekHovered(false)"
          @click="handleExpandFromPeek"
        />

        <!-- 完整展开态：分离角色互动与手持木牌快捷动作热区 -->
        <template v-else-if="!companion.collapsed.value && (phase === 'ready' || phase === 'fallback')">
          <button
            v-if="characterStyle || phase === 'fallback'"
            type="button"
            data-testid="mascot-character-hit"
            :class="['mascot-dock__hit', phase === 'fallback' && 'mascot-dock__hit--fallback']"
            :style="phase === 'ready' ? characterStyle : undefined"
            :aria-label="t('mascot.characterLabel', { name: companion.mascotName.value })"
            :title="t('mascot.characterHint')"
            @click="companion.handleCharacterTap"
          />
          <button
            v-if="phase === 'ready' && signStyle"
            type="button"
            data-testid="mascot-sign-hit"
            class="mascot-dock__hit mascot-dock__hit--sign"
            :style="signStyle"
            :aria-label="signLabel"
            :title="signLabel"
            @pointerenter="signFocused = true"
            @pointerleave="signFocused = false"
            @focus="signFocused = true"
            @blur="signFocused = false"
            @click="companion.handleSignClick"
          />
        </template>
      </div>

      <Transition name="mascot-pedestal">
        <div
          v-if="!companion.collapsed.value"
          class="mascot-dock__pedestal"
          :class="{ 'is-active': companion.assistantOpen.value }"
        >
          <button
            ref="askToggleEl"
            type="button"
            data-testid="mascot-ask-toggle"
            class="mascot-dock__pedestal-btn"
            :class="{ 'is-selected': companion.assistantOpen.value }"
            :aria-label="t('mascot.askOpen', { name: companion.mascotName.value })"
            @click="companion.assistantOpen.value = !companion.assistantOpen.value"
          >
            <UIcon name="i-lucide-sparkles" class="size-3.5 text-[var(--md-sys-color-primary)]" />
            <span>{{ t('mascot.askOpen', { name: companion.mascotName.value }) }}</span>
          </button>
          <span class="mascot-dock__pedestal-sep" aria-hidden="true" />
          <button
            type="button"
            data-testid="mascot-collapse-button"
            class="mascot-dock__pedestal-btn mascot-dock__pedestal-btn--collapse"
            :aria-label="t('mascot.collapseHint')"
            :title="t('mascot.collapseHint')"
            @click="handleCollapseToPeek"
          >
            <UIcon name="i-mdi-chevron-left" class="size-4" />
            <span>{{ t('mascot.collapse') }}</span>
          </button>
        </div>
      </Transition>
    </div>
  </aside>
</template>

<style scoped>
/*
 * 外层锚点直接对齐左侧导航栏右边界（`left: var(--sidebar-width)`），绝不对 `left` 叠加 transition：
 * `.app-shell` 已对 `@property --sidebar-width` 做 300ms 连续插值，此处直接消费同帧变量值即可实现零延迟跟随；
 * 展开/收起时的水平探出量由内层 `.mascot-dock__stage-wrap` 的 GPU `transform` 承担。
 */
.mascot-dock {
  position: fixed;
  left: 0;
  bottom: calc(var(--footer-dock-visible-height, 0px) + 3.5rem + env(safe-area-inset-bottom));
  z-index: 32;
  pointer-events: none;
  opacity: 0;
  clip-path: inset(-250% -500% -30% 0);
  transition:
    bottom 320ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 180ms ease;
}
.mascot-dock.is-ready {
  opacity: 1;
}
.mascot-dock.is-expanded {
  bottom: calc(var(--footer-dock-visible-height, 0px) + 0.875rem + env(safe-area-inset-bottom));
  z-index: 34;
}

@media (min-width: 1024px) {
  .mascot-dock {
    left: var(--sidebar-width, 16.5rem);
    bottom: 5.5rem;
  }
  .mascot-dock.is-expanded {
    bottom: 2.875rem;
  }
}

.mascot-dock__stage-wrap {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  transform: translate3d(0, 0, 0);
  transition: transform 340ms cubic-bezier(0.22, 1, 0.36, 1);
}
.mascot-dock.is-expanded .mascot-dock__stage-wrap {
  transform: translate3d(0.75rem, 0, 0);
}
@media (min-width: 1024px) {
  .mascot-dock.is-expanded .mascot-dock__stage-wrap {
    transform: translate3d(1.125rem, 0, 0);
  }
}

/* 绝对定位气泡：独立于舞台宽度，左边缘对齐角色，紧贴帽顶上方且全程零水平位移 */
.mascot-dock__bubble {
  position: absolute;
  left: 0;
  bottom: calc(100% - 0.125rem);
  z-index: 3;
  width: max-content;
  max-width: min(15.5rem, calc(100vw - 2rem));
  padding: 0.625rem 0.875rem;
  border-radius: 1.125rem 1.125rem 1.125rem 0.375rem;
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 42%, transparent);
  background: color-mix(in srgb, var(--md-sys-color-surface-container-high) 94%, transparent);
  backdrop-filter: blur(18px);
  color: var(--md-sys-color-on-surface);
  font-size: 0.8125rem;
  font-weight: 500;
  line-height: 1.45;
  box-shadow: 0 10px 26px -6px rgb(0 0 0 / 0.2);
  pointer-events: auto;
}

.mascot-dock__peek-hint {
  position: absolute;
  left: 0.75rem;
  top: -0.5rem;
  z-index: 3;
  white-space: nowrap;
  border-radius: 9999px;
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 45%, transparent);
  background: color-mix(in srgb, var(--md-sys-color-surface-container-high) 92%, transparent);
  backdrop-filter: blur(14px);
  padding: 0.25rem 0.625rem;
  color: var(--md-sys-color-on-surface);
  font-size: 0.75rem;
  font-weight: 600;
  box-shadow: 0 6px 18px -4px rgb(0 0 0 / 0.18);
  opacity: 0;
  transform: translateX(-0.375rem) scale(0.94);
  transition: opacity 180ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}
.mascot-dock.is-peeking:hover .mascot-dock__peek-hint,
.mascot-dock.is-peeking:focus-within .mascot-dock__peek-hint {
  opacity: 1;
  transform: translateX(0) scale(1);
}

.mascot-dock__popover-slot {
  position: absolute;
  left: 0;
  bottom: calc(100% + 0.5rem);
  z-index: 4;
}
@media (min-width: 640px) {
  .mascot-dock__popover-slot {
    left: calc(100% + 0.75rem);
    bottom: 0;
  }
}

/* 舞台比例（~0.755），精确匹配留出帽顶抬头余量后的相机视口 */
.mascot-dock__stage {
  position: relative;
  width: 9.5rem;
  height: 12.625rem;
  user-select: none;
  transform-origin: 18% 74%;
  transition: transform 360ms cubic-bezier(0.22, 1, 0.36, 1);
}
@media (min-width: 1024px) {
  .mascot-dock__stage {
    width: 10.75rem;
    height: 14.25rem;
  }
}
@media (min-width: 1440px) {
  .mascot-dock__stage {
    width: 11.25rem;
    height: 14.875rem;
  }
}

/* 左侧栏门后探头姿态：外层舞台位置恒定贴边（悬停绝不整体外移暴露空白胸口，改由 Live2D 歪头笑眼与发丝物理响应悬停） */
.mascot-dock.is-peeking .mascot-dock__stage {
  transform: translate3d(-53%, -2%, 0) rotate(30deg) scale(0.84);
}
@media (min-width: 1024px) {
  .mascot-dock.is-peeking .mascot-dock__stage {
    transform: translate3d(-51%, -2%, 0) rotate(30deg) scale(0.88);
  }
}

.mascot-dock__canvas,
.mascot-dock__fallback-frame {
  display: block;
  width: 100%;
  height: 100%;
}
.mascot-dock__fallback-frame {
  overflow: hidden;
}
.mascot-dock__fallback {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  transform: scale(1.36);
  transform-origin: 50% 48%;
  pointer-events: none;
}

.mascot-dock__peek-hit {
  position: absolute;
  /* 静态替代图的脸部热区；动态模型使用渲染器提供的轮廓。 */
  left: 33%;
  top: 20%;
  width: 45%;
  height: 38%;
  clip-path: ellipse(50% 48%);
  border: 0;
  background: transparent;
  padding: 0;
  cursor: pointer;
  pointer-events: auto;
}
.mascot-dock__peek-hit:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: -4px;
  border-radius: 1rem;
}

.mascot-dock__hit {
  position: absolute;
  border: 0;
  background: transparent;
  padding: 0;
  cursor: pointer;
  pointer-events: auto;
}
.mascot-dock__hit--fallback {
  inset: 0;
}
.mascot-dock__hit:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
  border-radius: 0.75rem;
}

.mascot-dock__pedestal {
  position: relative;
  z-index: 2;
  display: inline-flex;
  height: 2.125rem;
  margin-top: 0.25rem;
  align-items: center;
  gap: 0.1875rem;
  padding: 0.1875rem 0.25rem;
  border-radius: 9999px;
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 45%, transparent);
  background: color-mix(in srgb, var(--md-sys-color-surface-container-high) 92%, transparent);
  backdrop-filter: blur(18px);
  box-shadow: 0 8px 22px -6px rgb(0 0 0 / 0.18);
  pointer-events: auto;
  transition: box-shadow 180ms ease;
}
.mascot-dock__pedestal-sep {
  width: 1px;
  height: 0.9375rem;
  background: color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent);
}
.mascot-dock__pedestal-btn {
  display: inline-flex;
  height: 1.75rem;
  align-items: center;
  gap: 0.3125rem;
  padding-inline: 0.5625rem;
  border-radius: 9999px;
  color: var(--md-sys-color-on-surface);
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}
.mascot-dock__pedestal-btn--collapse {
  gap: 0.125rem;
  padding-inline: 0.3125rem 0.5rem;
  color: var(--md-sys-color-on-surface-variant);
}
.mascot-dock__pedestal-btn:hover,
.mascot-dock__pedestal-btn.is-selected {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}
.mascot-dock__pedestal-btn:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 1px;
}

.mascot-pedestal-enter-active,
.mascot-pedestal-leave-active {
  transition: opacity 180ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}
.mascot-pedestal-enter-from,
.mascot-pedestal-leave-to {
  opacity: 0;
  transform: translateY(0.375rem) scale(0.92);
}

.mascot-bubble-enter-active,
.mascot-bubble-leave-active {
  transition: opacity 180ms ease, transform 200ms var(--md-motion-emphasized);
  transform-origin: bottom left;
}
.mascot-bubble-enter-from,
.mascot-bubble-leave-to {
  opacity: 0;
  transform: translateY(0.375rem) scale(0.95);
}
@media (prefers-reduced-motion: reduce) {
  .mascot-dock,
  .mascot-dock__stage-wrap,
  .mascot-dock__stage,
  .mascot-dock__peek-hint,
  .mascot-pedestal-enter-active,
  .mascot-pedestal-leave-active,
  .mascot-bubble-enter-active,
  .mascot-bubble-leave-active { transition: none; }
}
</style>
