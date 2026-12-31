<script setup lang="ts">
/**
 * 游戏作品卡：在保持与全站统一信息契约（1 行标题、最多 2 行简介、标签、作者与统计）的前提下，
 * 采用「2:1 宽银幕胶囊画框 + 按需贴底 MD3 Tonal 规格条（左平台图标、右引擎名）」构建纯平辨识轮廓；
 * 桌面端悬停停留后按需加载并静默交叉淡入轮播实机截图，移动端零冗余像素与零额外流量。
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useReducedMotion } from '../../../composables/ui/useReducedMotion'
import { safeImageUrl } from '../../../utils/safeUrl'
import { vImageFailure } from '../../../utils/imageFailure'
import type { GameCardData } from '../../../types/content'
import { GAME_PLATFORM_ICONS, normalizeGamePlatforms } from '../../../features/content/presentation/gameInfo'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'
import ContentCardTags from '../common/ContentCardTags.vue'
import ContentCardSummary from '../common/ContentCardSummary.vue'

/** 悬停停留超过该时长后再启动实机图轮播，避免光标快速扫过网格时触发无效下载。 */
const HOVER_PREVIEW_DELAY_MS = 300
/** 实机截图轮播间隔（毫秒）。 */
const SHOT_ROTATE_INTERVAL_MS = 1800

const props = withDefaults(defineProps<{
  data: GameCardData
  rank?: number
}>(), {
  rank: 0
})

const { t } = useI18n()
const reducedMotion = useReducedMotion()

const coverFailed = ref(false)
const avatarFailed = ref(false)
const failedShots = ref<ReadonlySet<string>>(new Set())
const loadedShots = ref<ReadonlySet<string>>(new Set())
const previewMounted = ref(false)
const previewActive = ref(false)
const activeShotIndex = ref(0)

let startTimer: ReturnType<typeof setTimeout> | null = null
let rotateTimer: ReturnType<typeof setInterval> | null = null

function clearTimers() {
  if (startTimer !== null) {
    clearTimeout(startTimer)
    startTimer = null
  }
  if (rotateTimer !== null) {
    clearInterval(rotateTimer)
    rotateTimer = null
  }
}

function stopPreview() {
  clearTimers()
  previewActive.value = false
  activeShotIndex.value = 0
}

watch(() => props.data.coverUrl, () => {
  coverFailed.value = false
  stopPreview()
})
watch(() => props.data.avatarUrl, () => { avatarFailed.value = false })
watch(() => props.data.screenshots, () => {
  failedShots.value = new Set()
  loadedShots.value = new Set()
  previewMounted.value = false
  stopPreview()
})
watch(reducedMotion, (reduced) => {
  if (reduced) stopPreview()
})
onBeforeUnmount(clearTimers)

const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
const avatarUrl = computed(() => safeImageUrl(props.data.avatarUrl))
const hasAvatar = computed(() => Boolean(avatarUrl.value && !avatarFailed.value))

const platforms = computed(() => normalizeGamePlatforms(props.data.platforms))
const engineLabel = computed(() => props.data.engine?.trim() ?? '')
const hasSpec = computed(() => platforms.value.length > 0 || Boolean(engineLabel.value))
const platformsLabel = computed(() => platforms.value.map(platform => t(`game.detail.platforms.${platform}`)).join(' / '))

const visibleScreenshots = computed(() => {
  const result: string[] = []
  const seen = new Set<string>(coverUrl.value ? [coverUrl.value] : [])
  for (const raw of props.data.screenshots ?? []) {
    const safe = safeImageUrl(raw)
    if (!safe || seen.has(safe) || failedShots.value.has(safe)) continue
    seen.add(safe)
    result.push(safe)
    if (result.length >= 4) break
  }
  return result
})

const canHoverPreview = computed(() => hasCover.value && visibleScreenshots.value.length > 0)
const showProgress = computed(() => previewActive.value && visibleScreenshots.value.length > 1)
const detailHref = computed(() => `/games/${encodeURIComponent(props.data.id)}`)

/**
 * 渐进式挂载悬停实机图：仅挂载当前帧及已就绪帧的下一张预热帧，避免悬停瞬间并发拉取全部高清截图。
 */
const mountedScreenshotCount = computed(() => {
  if (!previewMounted.value) return 0
  const shots = visibleScreenshots.value
  let highestLoaded = -1
  for (let i = 0; i < shots.length; i++) {
    if (loadedShots.value.has(shots[i]!)) highestLoaded = i
  }
  const desired = Math.max(1, activeShotIndex.value + 1, highestLoaded + 2)
  return Math.min(shots.length, desired)
})

const renderedScreenshots = computed(() => visibleScreenshots.value.slice(0, mountedScreenshotCount.value))

function isTouchOnly(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(hover: none)').matches)
}

function ensureRotationTimer() {
  if (!previewActive.value || rotateTimer !== null || visibleScreenshots.value.length <= 1) return
  const firstShot = visibleScreenshots.value[0]
  if (!firstShot || !loadedShots.value.has(firstShot)) return
  rotateTimer = setInterval(() => {
    const shots = visibleScreenshots.value
    const count = shots.length
    if (count <= 1) {
      clearTimers()
      return
    }
    const currentUrl = shots[activeShotIndex.value]
    if (currentUrl && !loadedShots.value.has(currentUrl)) return
    activeShotIndex.value = (activeShotIndex.value + 1) % count
  }, SHOT_ROTATE_INTERVAL_MS)
}

function onCardEnter() {
  if (!canHoverPreview.value || isTouchOnly() || reducedMotion.value) return
  clearTimers()
  startTimer = setTimeout(() => {
    startTimer = null
    if (!canHoverPreview.value) return
    previewMounted.value = true
    previewActive.value = true
    activeShotIndex.value = 0
    ensureRotationTimer()
  }, HOVER_PREVIEW_DELAY_MS)
}

function markShotLoaded(url: string) {
  if (!loadedShots.value.has(url)) {
    loadedShots.value = new Set([...loadedShots.value, url])
  }
  ensureRotationTimer()
}

function onShotLoad(url: string, event?: Event) {
  if (loadedShots.value.has(url)) return
  const img = event?.currentTarget
  if (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement && typeof img.decode === 'function') {
    img.decode().then(() => markShotLoaded(url), () => markShotLoaded(url))
    return
  }
  markShotLoaded(url)
}

function onShotError(url: string) {
  if (failedShots.value.has(url)) return
  failedShots.value = new Set([...failedShots.value, url])
  const count = visibleScreenshots.value.length
  if (count === 0) {
    stopPreview()
  } else if (activeShotIndex.value >= count) {
    activeShotIndex.value = 0
  }
}
</script>

<template>
  <div
    data-testid="game-card"
    class="game-card group relative flex min-w-0 flex-col gap-2 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] p-2 sm:gap-3 sm:p-4"
    @mouseenter="onCardEnter"
    @mouseleave="stopPreview"
  >
    <NuxtLink
      data-testid="game-card-link"
      :to="detailHref"
      :aria-label="data.title"
      class="absolute inset-0 z-10 rounded-[inherit] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400"
    />

    <div
      data-testid="game-card-showcase"
      class="game-card__showcase md3-card-media md3-card--integrated shrink-0"
      :class="{ 'game-card__showcase--with-spec': hasSpec }"
    >
      <div
        data-testid="game-card-thumb"
        class="game-card__thumb aspect-[2/1] bg-[var(--ef-content-card-media)]"
      >
        <img
          v-if="hasCover"
          v-image-failure="() => { coverFailed = true }"
          decoding="async"
          data-testid="game-card-cover"
          class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02] motion-reduce:transition-none"
          :src="coverUrl"
          :alt="data.title"
          loading="lazy"
        >
        <ContentCoverPlaceholder v-else kind="game" :title="data.title" />

        <template v-if="previewMounted && hasCover">
          <img
            v-for="(shot, index) in renderedScreenshots"
            :key="shot"
            :data-testid="`game-card-shot-${index}`"
            data-img-fade-ignore
            decoding="async"
            class="game-card__shot-layer"
            :class="{ 'is-visible': previewActive && index === activeShotIndex && loadedShots.has(shot) }"
            :src="shot"
            alt=""
            aria-hidden="true"
            @load="onShotLoad(shot, $event)"
            @error="onShotError(shot)"
          >
        </template>

        <span
          v-if="rank"
          data-testid="game-card-rank"
          class="absolute left-2 top-2 z-[3] rounded-[20px] bg-[var(--md-sys-color-surface-container-lowest)] px-2.5 py-1.5 text-xs font-black tabular-nums text-[var(--md-sys-color-on-surface)] backdrop-blur"
        >{{ String(rank).padStart(2, '0') }}</span>

        <div
          v-if="showProgress"
          data-testid="game-card-progress"
          class="game-card__progress"
          aria-hidden="true"
        >
          <span
            v-for="(shot, index) in visibleScreenshots"
            :key="shot"
            class="game-card__progress-seg"
            :class="{ 'is-active': index === activeShotIndex }"
          />
        </div>
      </div>

      <div
        v-if="hasSpec"
        data-testid="game-card-spec-bar"
        class="game-card__spec-bar"
      >
        <span
          v-if="platforms.length"
          data-testid="game-card-platforms"
          class="game-card__spec-platforms"
          :title="platformsLabel"
          :aria-label="platformsLabel"
        >
          <UIcon
            v-for="platform in platforms"
            :key="platform"
            :name="GAME_PLATFORM_ICONS[platform]"
            class="size-3 shrink-0"
            aria-hidden="true"
          />
        </span>
        <span
          v-if="engineLabel"
          data-testid="game-card-engine"
          class="game-card__spec-engine"
          :title="engineLabel"
        >{{ engineLabel }}</span>
      </div>
    </div>

    <div
      data-testid="game-card-content"
      class="flex min-w-0 flex-1 flex-col gap-1.5"
    >
      <h3
        data-testid="game-card-title"
        :title="data.title"
        class="min-w-0 truncate text-sm font-semibold leading-5 text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
      >
        {{ data.title }}
      </h3>
      <ContentCardSummary data-testid="game-card-summary" :text="data.summary" />
      <ContentCardTags :tags="data.tags" class="mt-1.5" />

      <div
        data-testid="game-card-meta"
        :title="data.author"
        class="content-card-meta mt-auto flex min-w-0 items-center gap-1.5 pt-1 text-[11px] text-slate-500 dark:text-slate-400"
      >
        <img
          v-if="hasAvatar"
          v-image-failure="() => { avatarFailed = true }"
          decoding="async"
          data-testid="game-card-avatar"
          class="size-5 shrink-0 rounded-full object-cover"
          :src="avatarUrl"
          :alt="data.author"
          loading="lazy"
        >
        <span
          v-else
          data-testid="game-card-avatar-fallback"
          class="grid size-5 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
        >
          <UIcon name="i-lucide-user" class="size-3" />
        </span>
        <span class="content-card-meta__name min-w-0 truncate">{{ data.author }}</span>
        <span data-testid="game-card-stats" class="ml-auto inline-flex shrink-0 items-center gap-2 text-slate-400 dark:text-slate-500">
          <span class="inline-flex min-w-0 items-center gap-1">
            <UIcon name="i-lucide-eye" class="size-3 shrink-0" />
            <span class="truncate tabular-nums">{{ data.views }}</span>
          </span>
          <span class="inline-flex min-w-0 items-center gap-1">
            <UIcon name="i-lucide-heart" class="size-3 shrink-0" />
            <span class="truncate tabular-nums">{{ data.likes }}</span>
          </span>
        </span>
      </div>
    </div>
  </div>
</template>

<style src="../../../assets/css/game-card.css" />
