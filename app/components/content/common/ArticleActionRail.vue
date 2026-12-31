<script setup lang="ts">
/**
 * 通用资源操作栏：点赞 / 收藏 / 评论 / 分享 / 下载 等。
 *
 * 适用于视频详情、图集详情、文学详情、音乐详情等所有资源类详情页——
 * 字段都来自后端 ContentArticleDetail 的 actions 数组，行为通过 emit 抛给页面。
 *
 * 颜色使用主题语义角色；激活动作切换填充图标与底色，点击时短暂缩放。
 */
import { computed, watch } from 'vue'
import { useI18n } from '#imports'
import type { ArticleActionView } from '../../../features/content/api/articleDetail'
import { useFallingIconBurst } from '../../../composables/ui/useFallingIconBurst'
import { useFooterActionsTarget } from '../../../composables/ui/useFooterDock'

const footerTarget = useFooterActionsTarget()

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

const actionIconVariants: Record<string, { outline: string, filled: string }> = {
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
 * 普通动作和投票使用相同的按钮尺寸；颜色由组件语义样式统一处理。
 */
function buttonClass(key: string) {
  return [
    'article-action-button group relative inline-flex items-center justify-center overflow-hidden transition',
    isDisabled(key) ? 'cursor-not-allowed opacity-60' : '',
    key === 'download'
      ? 'order-last h-12 shrink-0 gap-2 rounded-full px-5 text-sm font-semibold max-[440px]:w-11 max-[440px]:gap-0 max-[440px]:px-0 lg:order-none lg:size-14 lg:gap-0 lg:p-0'
      : 'h-12 min-w-11 flex-1 flex-col gap-1 rounded-2xl px-1 text-xs font-medium lg:size-14 lg:min-w-0 lg:flex-none lg:gap-0 lg:rounded-full lg:p-0'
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

const {
  burstingKeys,
  fallingIcons,
  setTargetRef: setActionButtonRef,
  fallingIconStyle,
  spawnFallingIcon: spawnFallingParticle,
  triggerBurst
} = useFallingIconBurst({ iconSizePx: 24 })

function spawnFallingIcon(key: string) {
  const icon = actionIconVariants[key]?.filled
  if (icon) spawnFallingParticle(key, icon)
}

function handleClick(key: string) {
  if (isDisabled(key)) return
  triggerBurst(key)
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
    if (!prevSet.has(k)) triggerBurst(k)
  }
})
</script>

<template>
  <Teleport :to="footerTarget ?? 'body'" :disabled="!footerTarget">
    <div data-testid="article-action-rail" class="article-action-rail flex items-center justify-around gap-1 px-2 py-2 max-[380px]:gap-0.5 max-[380px]:px-1.5 lg:sticky lg:top-28 lg:flex-col lg:items-center lg:justify-start lg:gap-4 lg:p-0 lg:translate-x-3">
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
              <md-ripple />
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
            <md-ripple />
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
            <!-- 六个动作时带字的下载胶囊要 436px 才放得下：更窄的手机只留图标（按钮上有 aria-label），免得被屏幕切掉 -->
            <span v-else class="leading-none lg:hidden" :class="{ 'max-[440px]:hidden': action.key === 'download' }">{{ action.count ?? actionLabel(action) }}</span>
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
  </Teleport>
  <!-- 仅在客户端存在飘落粒子时挂载 Teleport，避免 SSR 阶段向 body 输出空 v-for 锚点导致水合游标错位 -->
  <Teleport v-if="fallingIcons.length > 0" to="body">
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
.article-action-rail {
  background: var(--md-sys-color-surface);
  color: var(--md-sys-color-on-surface-variant);
}
.article-action-button {
  background: transparent;
  color: var(--md-sys-color-on-surface-variant);
}
.article-action-button:hover { background: var(--md-sys-color-surface-container-highest); color: var(--md-sys-color-on-surface); }
.article-action-button[data-active="true"] {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}
.article-action-button[data-action-key="download"] {
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
}
.article-action-button[data-action-key="download"]:hover { background: color-mix(in srgb, var(--md-sys-color-on-primary-container) 8%, var(--md-sys-color-primary-container)); }
.article-action-button:disabled { opacity: 0.48; cursor: not-allowed; }
.article-action-button:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
@media (min-width: 1024px) {
  .article-action-rail { background: transparent; }
  .article-action-button { background: var(--md-sys-color-surface-container-low); }
}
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
