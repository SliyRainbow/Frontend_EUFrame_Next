<script setup lang="ts">
/**
 * 通用资源操作栏：点赞 / 收藏 / 评论 / 分享 / 下载 等。
 *
 * 适用于视频详情、图集详情、文学详情、音乐详情等所有资源类详情页——
 * 字段都来自后端 ContentArticleDetail 的 actions 数组，行为通过 emit 抛给页面。
 *
 * 视觉反馈（核心需求，参考 B 站操作栏）：
 *   - 未激活：图标 outline + 灰色，数字 slate-500
 *   - 已激活：图标蓝色填充感（外圈淡蓝 bg-blue-50 + 图标/数字 blue-500），用户瞬间感知"成功了"
 *   - 点击瞬间：图标 scale 弹一下（200ms），强化触感反馈
 *
 * 与原 VideoActionRail 的区别：
 *   - 名字脱掉 "Video" 前缀，实际职责本来就是通用 actions 列表
 *   - 视觉反馈强化：激活态从"只变文字色"升级为"图标圈背景色 + 数字主色"
 *   - 可选 active 状态从硬编码 (liked/collected) 改为基于 key 的 props.activeKeys 集合
 *     这样未来加新动作（投币、分享）的激活态也能复用
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { ArticleActionView } from '../../../features/content/api/article-detail'

const props = defineProps<{
  actions: ArticleActionView[]
  /** 已激活的动作 key 集合，例如 ['like', 'favorite'] 表示已点赞且已收藏 */
  activeKeys?: string[]
  /** 正在执行的动作 key；busy 和 disabled 动作均不会 emit。 */
  busyKeys?: string[]
  /** 不可执行的动作 key。 */
  disabledKeys?: string[]
  /** i18n 命名空间，默认 'video.detail.actions'。资源详情页通用化后调用方可覆盖 */
  i18nNamespace?: string
  /**
   * 详情数据加载中：开启后，没有 count 的动作项会渲染骨架灰条占位，避免
   * "刷新瞬间显示 0、加载完才出现真数字"的视觉跳变。已经有 count（含
   * 历史缓存值或乐观更新结果）的动作项不进入骨架态——保持 SWR 体验。
   */
  loading?: boolean
  /**
   * 追加"举报"动作（key='report'）。文案取全站共用的 report.action，
   * 不用各详情页自己的 i18n 命名空间——举报在哪都是同一件事。
   */
  showReport?: boolean
}>()

const skeletonItems = 4

const emit = defineEmits<{
  (e: 'action', payload: { key: string }): void
}>()

const { t, te } = useI18n()
const namespace = computed(() => props.i18nNamespace ?? 'video.detail.actions')
/** 举报追加在末尾，不参与 countable/骨架逻辑（它没有计数）。 */
const renderedActions = computed<ArticleActionView[]>(() => props.showReport
  ? [...props.actions, { key: 'report', icon: 'i-lucide-flag', label: t('report.action') }]
  : props.actions)

const activeSet = computed(() => new Set(props.activeKeys ?? []))
const busySet = computed(() => new Set(props.busyKeys ?? []))
const disabledSet = computed(() => new Set(props.disabledKeys ?? []))

const actionIconVariants: Record<string, { outline: string; filled: string }> = {
  like: { outline: 'i-mdi-thumb-up-outline', filled: 'i-mdi-thumb-up' },
  favorite: { outline: 'i-mdi-star-outline', filled: 'i-mdi-star' },
  comment: { outline: 'i-mdi-message-text-outline', filled: 'i-mdi-message-text' },
  share: { outline: 'i-mdi-share-variant-outline', filled: 'i-mdi-share-variant' },
  download: { outline: 'i-mdi-download-outline', filled: 'i-mdi-download' },
  score: { outline: 'i-mdi-triangle-outline', filled: 'i-mdi-triangle' },
  scoreDown: { outline: 'i-mdi-triangle-down-outline', filled: 'i-mdi-triangle-down' }
}

function isActive(key: string): boolean {
  return activeSet.value.has(key)
}

function isBusy(key: string): boolean {
  return busySet.value.has(key)
}

function isDisabled(key: string): boolean {
  return disabledSet.value.has(key) || isBusy(key)
}

function actionIcon(action: { key: string, icon: string }): string {
  const variant = actionIconVariants[action.key]
  if (!variant) return action.icon
  return isActive(action.key) ? variant.filled : variant.outline
}

function actionLabel(action: { key: string, label: string }): string {
  const i18nKey = `${namespace.value}.${action.key}`
  return te(i18nKey) ? t(i18nKey) : action.label
}

/** 投票组按「正向 · 反向」摊平成两项，模板里循环渲染，同一颗按钮不用写两遍。 */
function votePair(action: ArticleActionView) {
  return action.down ? [action, action.down] : []
}

/** 任一头激活，中间的计数就跟着变蓝。 */
function voteActive(action: ArticleActionView): boolean {
  return isActive(action.key) || (!!action.down && isActive(action.down.key))
}

/**
 * 圆形按钮的样式。抽成函数是因为投票组要渲染两颗同款按钮（正向 + 反向），
 * 内联在模板里就得把这一长串复制一遍。
 */
function buttonClass(key: string) {
  return [
    'group inline-flex items-center justify-center transition',
    isDisabled(key) ? 'cursor-not-allowed opacity-60' : '',
    key === 'download'
      ? 'order-last h-12 shrink-0 gap-2 rounded-full bg-blue-600 px-5 text-sm font-bold text-white hover:bg-blue-500 dark:bg-blue-500 lg:order-none lg:size-14 lg:gap-0 lg:border lg:border-slate-100 lg:bg-white lg:p-0 lg:text-slate-500 lg:hover:border-blue-100 lg:hover:bg-white lg:hover:text-blue-600 dark:lg:border-slate-800 dark:lg:bg-slate-900 dark:lg:text-slate-400 dark:lg:hover:bg-slate-900 dark:lg:hover:text-blue-400'
      : 'h-12 min-w-12 flex-col gap-1 rounded-2xl px-1 text-xs font-medium transition-colors lg:size-14 lg:min-w-0 lg:gap-0 lg:rounded-full lg:border lg:p-0',
    // 激活状态：图标圈背景变浅蓝 + 文字/数字变蓝
    key !== 'download' && isActive(key)
      ? 'text-blue-600 dark:text-blue-400 lg:border-blue-100 lg:bg-blue-50 dark:lg:border-blue-900/50 dark:lg:bg-blue-950/40'
      : '',
    // 未激活默认灰，hover 变蓝
    key !== 'download' && !isActive(key)
      ? 'text-slate-600 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400 lg:border-slate-100 lg:bg-white lg:text-slate-500 lg:hover:border-blue-100 dark:lg:border-slate-800 dark:lg:bg-slate-900 dark:lg:text-slate-400'
      : ''
  ]
}

/**
 * 是否为该动作渲染骨架条占位：当 loading 且该动作声明为计数动作（countable）
 * 且当前没有 count（既非首屏注水也非缓存命中）时为 true。
 *
 * 这个判断同时给移动端按钮内的数字行 + PC 端按钮下方的数字标签共用——保证
 * 两端骨架态一致，不会出现 "PC 显示骨架但移动端显示文字" 的割裂感。
 */
function showSkeletonCount(action: ArticleActionView): boolean {
  return Boolean(props.loading) && Boolean(action.countable) && !action.count
}

/**
 * 点击瞬间脉冲动画：被点击的 key 加进集合，200ms 后清除。
 * Vue 自带的 transition 不太适合这种"按钮被按"的微交互，直接用 ref + setTimeout 控制 class 最简单。
 */
const burstingKeys = ref<Set<string>>(new Set())

interface FallingIcon {
  id: number
  key: string
  icon: string
  x: number
  y: number
  vx: number
  vy: number
  forceX: number
  forceY: number
  rotation: number
  angularVelocity: number
  opacity: number
  elapsed: number
}

const actionButtonRefs = new Map<string, HTMLButtonElement>()
const fallingIcons = ref<FallingIcon[]>([])
let nextFallingIconId = 0
let fallingAnimationFrame: number | null = null
let fallingLastTimestamp = 0

function setActionButtonRef(key: string, element: unknown) {
  if (typeof HTMLButtonElement !== 'undefined' && element instanceof HTMLButtonElement) {
    actionButtonRefs.set(key, element)
  } else {
    actionButtonRefs.delete(key)
  }
}

function fallingIconStyle(icon: FallingIcon) {
  return {
    transform: `translate3d(${icon.x}px, ${icon.y}px, 0) rotate(${icon.rotation}deg)`,
    opacity: icon.opacity
  }
}

function animateFallingIcons(timestamp: number) {
  fallingAnimationFrame = null
  if (!fallingIcons.value.length) return

  const delta = fallingLastTimestamp ? Math.min((timestamp - fallingLastTimestamp) / 1000, 0.05) : 0
  fallingLastTimestamp = timestamp
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 0

  for (const icon of fallingIcons.value) {
    icon.vy += 980 * delta
    icon.x += icon.vx * delta
    icon.y += icon.vy * delta
    icon.rotation += icon.angularVelocity * delta
    icon.elapsed += delta
    icon.opacity = Math.max(0, 1 - icon.elapsed / 0.9)
  }

  fallingIcons.value = fallingIcons.value.filter(icon => icon.elapsed < 0.95 && (viewportHeight <= 0 || icon.y < viewportHeight + 48))
  if (fallingIcons.value.length && typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    fallingAnimationFrame = window.requestAnimationFrame(animateFallingIcons)
  }
}

function startFallingAnimation() {
  if (
    fallingAnimationFrame !== null
    || typeof window === 'undefined'
    || typeof window.requestAnimationFrame !== 'function'
    || !fallingIcons.value.length
  ) return
  fallingLastTimestamp = 0
  fallingAnimationFrame = window.requestAnimationFrame(animateFallingIcons)
}

function spawnFallingIcon(key: string) {
  const icon = actionIconVariants[key]?.filled
  const button = actionButtonRefs.get(key)
  if (!icon || !button || typeof window === 'undefined') return

  const rect = button.getBoundingClientRect()
  const angle = Math.random() * Math.PI * 2
  const force = 22 + Math.random() * 28
  const forceX = Math.cos(angle) * force
  const forceY = -72 + Math.sin(angle) * force * 0.45

  fallingIcons.value = [...fallingIcons.value, {
    id: nextFallingIconId++,
    key,
    icon,
    x: rect.left + (rect.width - 24) / 2,
    y: rect.top + (rect.height - 24) / 2,
    vx: forceX,
    vy: forceY,
    forceX,
    forceY,
    rotation: 0,
    angularVelocity: (Math.random() - 0.5) * 260,
    opacity: 1,
    elapsed: 0
  }]
  startFallingAnimation()
}

function handleClick(key: string) {
  if (isDisabled(key)) return
  burstingKeys.value = new Set([...burstingKeys.value, key])
  setTimeout(() => {
    const next = new Set(burstingKeys.value)
    next.delete(key)
    burstingKeys.value = next
  }, 220)
  emit('action', { key })
}

// 当 activeKeys 切到激活状态时，给该 key 也触发一次 burst（让"键盘/外部触发"的激活也有动画）
watch(() => props.activeKeys, (next, prev) => {
  const nextSet = new Set(next ?? [])
  const prevSet = new Set(prev ?? [])
  for (const k of prevSet) {
    if (!nextSet.has(k) && (k === 'like' || k === 'favorite')) spawnFallingIcon(k)
  }
  for (const k of nextSet) {
    if (!prevSet.has(k)) {
      handleClickBurst(k)
    }
  }
})

function handleClickBurst(key: string) {
  burstingKeys.value = new Set([...burstingKeys.value, key])
  setTimeout(() => {
    const next = new Set(burstingKeys.value)
    next.delete(key)
    burstingKeys.value = next
  }, 220)
}

onBeforeUnmount(() => {
  if (
    fallingAnimationFrame !== null
    && typeof window !== 'undefined'
    && typeof window.cancelAnimationFrame === 'function'
  ) {
    window.cancelAnimationFrame(fallingAnimationFrame)
  }
  fallingAnimationFrame = null
  fallingIcons.value = []
  actionButtonRefs.clear()
})
</script>

<template>
  <div data-testid="article-action-rail" class="fixed inset-x-4 bottom-14 z-30 flex items-center justify-around gap-2 rounded-[1.75rem] border border-white/70 bg-white/80 px-3 py-2 backdrop-blur-xl dark:border-slate-700/70 dark:bg-slate-900/80 lg:sticky lg:inset-auto lg:top-28 lg:z-auto lg:flex-col lg:items-center lg:justify-start lg:gap-4 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none lg:translate-x-3 dark:lg:bg-transparent">
    <!-- 每个动作在 PC 端是 [圆形按钮 + 计数文字] 的纵向组合；移动端用 display:contents
         让 wrapper 透明，button 直接作为父级 flex item，保持原有移动端行间布局不变。
         断点选 lg(1024px)：与 AppShell 的左侧导航显示断点对齐——左侧导航出现时，
         ActionRail 必须同步切到 PC 形态（左侧 sticky 圆形列），否则在 iPad mini
         横屏（1133px）这类中等屏幕上会出现"左导航 + 浮动底栏"双工具栏并存的视觉冲突。 -->
    <template v-if="loading && !actions.length">
      <div
        v-for="n in skeletonItems"
        :key="`skeleton-${n}`"
        data-testid="rail-action-skeleton"
        class="contents lg:flex lg:flex-col lg:items-center lg:gap-1"
        aria-hidden="true"
      >
        <div class="h-12 min-w-12 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800 lg:size-14 lg:min-w-0 lg:rounded-full" />
        <div class="hidden h-3 w-6 animate-pulse rounded bg-slate-200 dark:bg-slate-800 lg:block" />
      </div>
    </template>
    <div
      v-for="action in renderedActions"
      v-else
      :key="action.key"
      :data-testid="action.down ? 'rail-vote-group' : undefined"
      :class="action.down
        ? 'flex items-center gap-1 lg:flex-col'
        : 'contents lg:flex lg:flex-col lg:items-center lg:gap-1'"
    >
      <!-- 投票组：正向按钮 · 计数 · 反向按钮。移动端横排、PC 端竖排。
           计数始终渲染（哪怕是 0 或负数），否则两颗箭头贴在一起没有着落点。 -->
      <template v-if="action.down">
        <template v-for="(vote, index) in votePair(action)" :key="vote.key">
          <button
            :ref="element => setActionButtonRef(vote.key, element)"
            :data-action-key="vote.key"
            :data-active="isActive(vote.key) ? 'true' : 'false'"
            :data-busy="isBusy(vote.key) ? 'true' : 'false'"
            type="button"
            :disabled="isDisabled(vote.key)"
            :class="buttonClass(vote.key)"
            :aria-label="actionLabel(vote)"
            :aria-pressed="isActive(vote.key) ? 'true' : 'false'"
            :aria-busy="isBusy(vote.key) ? 'true' : undefined"
            :aria-disabled="isDisabled(vote.key) ? 'true' : undefined"
            :title="actionLabel(vote)"
            @click="handleClick(vote.key)"
          >
            <UIcon
              :name="actionIcon(vote)"
              :class="['size-6 transition-transform', burstingKeys.has(vote.key) ? 'scale-125' : 'scale-100']"
            />
          </button>
          <span
            v-if="index === 0"
            data-testid="rail-vote-count"
            class="min-w-6 text-center text-xs font-medium leading-none"
            :class="voteActive(action)
              ? 'text-blue-600 dark:text-blue-400'
              : 'text-slate-500 dark:text-slate-400'"
          >{{ action.count ?? '0' }}</span>
        </template>
      </template>

      <template v-else>
      <button
        :ref="element => setActionButtonRef(action.key, element)"
        :data-action-key="action.key"
        :data-active="isActive(action.key) ? 'true' : 'false'"
        :data-busy="isBusy(action.key) ? 'true' : 'false'"
        type="button"
        :disabled="isDisabled(action.key)"
        :class="buttonClass(action.key)"
        :aria-label="actionLabel(action)"
        :aria-pressed="action.toggle ? (isActive(action.key) ? 'true' : 'false') : undefined"
        :aria-busy="isBusy(action.key) ? 'true' : undefined"
        :aria-disabled="isDisabled(action.key) ? 'true' : undefined"
        :title="action.count ? `${actionLabel(action)} ${action.count}` : actionLabel(action)"
        @click="handleClick(action.key)"
      >
        <UIcon
          :name="actionIcon(action)"
          :class="[
            'size-6 transition-transform',
            // 点击瞬间脉冲：scale 跳一下回弹
            burstingKeys.has(action.key) ? 'scale-125' : 'scale-100'
          ]"
        />
        <!-- 移动端：图标下方紧贴显示 count 或 label（按钮内 column 布局）。PC 端隐藏，
             改由 button 外的 span 承载，避免把圆形按钮撑开。
             loading 状态下计数动作渲染骨架条占位，保持视觉宽度稳定。 -->
        <span
          v-if="showSkeletonCount(action)"
          data-testid="rail-count-skeleton-mobile"
          class="block h-3 w-6 animate-pulse rounded bg-slate-200 dark:bg-slate-700 lg:hidden"
          aria-hidden="true"
        />
        <span v-else class="leading-none lg:hidden">{{ action.count ?? actionLabel(action) }}</span>
      </button>
      <!-- PC 端单独的 count 标签，挂在圆形按钮下方。仅当 action 有 count 或 loading 中
           的计数动作（骨架）时显示；下载、分享这类纯交互动作即便 loading 也不渲染。
           颜色跟随激活态：已点赞/已收藏时变蓝，与按钮内图标视觉一致。 -->
      <span
        v-if="showSkeletonCount(action)"
        data-testid="rail-count-skeleton"
        class="hidden h-3 w-6 animate-pulse rounded bg-slate-200 dark:bg-slate-700 lg:block"
        aria-hidden="true"
      />
      <span
        v-else-if="action.count && action.key !== 'download'"
        class="hidden text-xs font-medium leading-none lg:block"
        :class="isActive(action.key)
          ? 'text-blue-600 dark:text-blue-400'
          : 'text-slate-500 dark:text-slate-400'"
      >{{ action.count }}</span>
      </template>
    </div>
  </div>
  <Teleport to="body">
    <span
      v-for="falling in fallingIcons"
      :key="falling.id"
      data-testid="article-action-falling-icon"
      :data-action-key="falling.key"
      :data-force-x="falling.forceX"
      :data-force-y="falling.forceY"
      class="article-action-falling-icon"
      :style="fallingIconStyle(falling)"
      aria-hidden="true"
    >
      <UIcon :name="falling.icon" class="size-6" />
    </span>
  </Teleport>
</template>

<style scoped>
.article-action-falling-icon {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 80;
  display: inline-flex;
  width: 1.5rem;
  height: 1.5rem;
  pointer-events: none;
  color: var(--md-sys-color-primary);
  transform-origin: center;
  will-change: transform, opacity;
}

@media (prefers-reduced-motion: reduce) {
  .article-action-falling-icon {
    display: none;
  }
}
</style>
