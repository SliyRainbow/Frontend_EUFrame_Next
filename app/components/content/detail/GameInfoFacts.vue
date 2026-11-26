<script setup lang="ts">
/** 游戏资料的卡片内展示与页头紧凑展示，共用字段映射和加载占位。 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { GamePlatform } from '../../../features/content/model/game'
import type { GameInfoSummary } from '../../../features/content/presentation/content-game-info'

const props = withDefaults(defineProps<{ info: GameInfoSummary; variant?: 'inline' | 'card'; loading?: boolean }>(), { variant: 'inline', loading: false })
const { t } = useI18n()

const PLATFORM_ICONS: Record<GamePlatform, string> = {
  WINDOWS: 'i-mdi-microsoft-windows', MACOS: 'i-mdi-apple', LINUX: 'i-mdi-linux',
  ANDROID: 'i-mdi-android', IOS: 'i-mdi-apple-ios', WEB: 'i-lucide-globe', OTHER: 'i-lucide-package'
}
/** 字标图标已包含平台名称，辅助文本保留完整名称供屏幕阅读器读取。 */
const WORDMARK_PLATFORMS: ReadonlySet<GamePlatform> = new Set(['IOS'])
const facts = computed(() => ([
  ['versions', 'i-lucide-tag', t('game.detail.versionsLabel'), props.info.versions.join(' · ')],
  ['developer', 'i-lucide-code-xml', t('game.detail.developer'), props.info.developer],
  ['engine', 'i-lucide-cog', t('game.detail.engine'), props.info.engine],
  ['releaseDate', 'i-lucide-calendar', t('game.detail.releaseDate'), props.info.releaseDate]
] as const).filter(([, , , value]) => value).map(([key, icon, label, value]) => ({ key, icon, label, value })))
const platformNames = computed(() => props.info.platforms.map(platform => t(`game.detail.platforms.${platform}`)).join(' / '))
const fieldCount = computed(() => (props.info.platforms.length ? 1 : 0) + facts.value.length)
const isBalancedCard = computed(() => props.variant === 'card' && (props.loading || fieldCount.value >= 3))
</script>

<template>
  <dl
    :data-testid="loading ? 'game-info-skeleton' : 'game-detail-info'"
    class="game-info"
    :class="[
      variant === 'card' && 'game-info--card bg-[var(--md-sys-color-surface-container-lowest)] dark:bg-[var(--md-sys-color-surface-container-high)]',
      isBalancedCard && 'is-balanced'
    ]"
    :aria-hidden="loading || undefined"
    :aria-label="t('game.detail.infoTitle')"
  >
    <template v-if="loading">
      <div v-for="field in 5" :key="field" class="game-info__field" :class="{ 'game-info__field--platforms': field === 1 }">
        <dt><span class="game-info__skeleton-label ef-shimmer" /></dt>
        <dd><span class="game-info__skeleton-value ef-shimmer" /></dd>
      </div>
    </template>
    <template v-else>
      <div v-if="info.platforms.length" data-testid="game-detail-platforms" class="game-info__field game-info__field--platforms" :title="`${t('game.detail.platformsLabel')}：${platformNames}`">
        <dt :class="{ 'sr-only': variant === 'inline' }">
          <UIcon v-if="variant === 'card'" name="i-lucide-monitor-smartphone" class="game-info__dt-icon size-3.5 shrink-0" aria-hidden="true" />{{ t('game.detail.platformsLabel') }}
        </dt>
        <dd class="game-info__platforms">
          <span v-for="platform in info.platforms" :key="platform" :class="variant === 'card' ? 'game-info__platform-pill' : 'inline-flex items-center gap-1'">
            <UIcon :name="PLATFORM_ICONS[platform]" class="size-3.5 shrink-0" aria-hidden="true" />
            <span :class="WORDMARK_PLATFORMS.has(platform) ? 'sr-only' : '@max-[30rem]:sr-only'">{{ t(`game.detail.platforms.${platform}`) }}</span>
          </span>
        </dd>
      </div>
      <div v-for="fact in facts" :key="fact.key" :data-testid="`game-detail-${fact.key}`" class="game-info__field" :title="`${fact.label}：${fact.value}`">
        <dt :class="{ 'sr-only': variant === 'inline' }">
          <UIcon v-if="variant === 'card'" :name="fact.icon" class="game-info__dt-icon size-3.5 shrink-0" aria-hidden="true" />{{ fact.label }}
        </dt>
        <dd class="flex min-w-0 items-center gap-1">
          <UIcon v-if="variant === 'inline'" :name="fact.icon" class="size-4 shrink-0" aria-hidden="true" />
          <span class="truncate" :class="{ 'game-info__version-pill': variant === 'card' && fact.key === 'versions', 'tabular-nums': fact.key === 'releaseDate' || fact.key === 'versions' }">{{ fact.value }}</span>
        </dd>
      </div>
    </template>
  </dl>
</template>

<style scoped>
.game-info {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.375rem 1rem;
}
.game-info__field { position: relative; min-width: 0; max-width: 100%; }
.game-info__platforms { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.5rem; }
.game-info--card {
  width: 100%;
  align-items: stretch;
  gap: 0.625rem 1rem;
  border-radius: var(--md-sys-shape-medium) var(--md-sys-shape-medium) calc(var(--ef-card-radius-xl) - 0.5rem) calc(var(--ef-card-radius-xl) - 0.5rem);
  padding: 0.6875rem 1rem;
}
.game-info--card .game-info__field {
  flex: 0 1 auto;
  min-width: min(5.5rem, 100%);
  padding-right: 0.5rem;
}
.game-info--card .game-info__field:last-child {
  padding-right: 0;
}
.game-info--card:not(.is-balanced) .game-info__field + .game-info__field::before {
  content: '';
  position: absolute;
  left: -0.5rem;
  top: 0.1875rem;
  bottom: 0.1875rem;
  width: 1px;
  background: color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent);
}
@container (min-width: 34rem) {
  .game-info--card.is-balanced {
    flex-wrap: nowrap;
    gap: 0.75rem 1.5rem;
  }
  .game-info--card.is-balanced .game-info__field {
    flex: 1 1 auto;
    min-width: 0;
    padding-right: 0;
  }
  .game-info--card.is-balanced .game-info__field--platforms {
    flex-shrink: 2;
  }
  .game-info--card.is-balanced .game-info__field + .game-info__field::before {
    content: '';
    position: absolute;
    left: -0.75rem;
    top: 0.1875rem;
    bottom: 0.1875rem;
    width: 1px;
    background: color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent);
  }
}
@container (max-width: 33.99rem) {
  .game-info--card.is-balanced {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem 1rem;
  }
  .game-info--card.is-balanced .game-info__field {
    min-width: 0;
    padding-right: 0;
  }
  .game-info--card.is-balanced .game-info__field:last-child:nth-child(odd) {
    grid-column: 1 / -1;
  }
  .game-info--card.is-balanced .game-info__field:nth-child(even)::before {
    content: '';
    position: absolute;
    left: -0.5rem;
    top: 0.125rem;
    bottom: 0.125rem;
    width: 1px;
    background: color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent);
  }
}
.game-info--card dt {
  display: flex;
  height: 1.125rem;
  align-items: center;
  gap: 0.3125rem;
  margin-bottom: 0.25rem;
  font-size: 0.75rem;
  line-height: 1.125rem;
  font-weight: 500;
  color: var(--md-sys-color-on-surface-variant);
}
.game-info__dt-icon {
  color: var(--md-sys-color-primary);
  opacity: 0.85;
}
.game-info--card dd {
  display: flex;
  min-height: 1.5rem;
  align-items: center;
  font-size: 0.875rem;
  line-height: 1.25rem;
  font-weight: 600;
}
.game-info__platform-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-secondary-container);
  padding: 0.125rem 0.5rem;
  color: var(--md-sys-color-on-secondary-container);
  font-size: 0.75rem;
  line-height: 1.125rem;
  font-weight: 600;
}
@container (max-width: 30rem) {
  .game-info--card {
    border-radius: var(--md-sys-shape-medium) var(--md-sys-shape-medium) calc(var(--ef-card-radius-xl) - 0.375rem) calc(var(--ef-card-radius-xl) - 0.375rem);
    padding: 0.625rem 0.75rem;
  }
  .game-info__platform-pill { padding-inline: 0.375rem; }
}
.game-info__version-pill {
  border-radius: var(--md-sys-shape-small);
  background: color-mix(in srgb, var(--md-sys-color-primary-container) 72%, transparent);
  padding: 0.125rem 0.4375rem;
  color: var(--md-sys-color-on-primary-container);
  font-size: 0.8125rem;
  line-height: 1.125rem;
}
.game-info__skeleton-label, .game-info__skeleton-value { display: block; max-width: 100%; border-radius: var(--md-sys-shape-small); }
.game-info__skeleton-label { width: 3.5rem; height: 0.75rem; }
.game-info__skeleton-value { width: 5rem; height: 0.875rem; }
</style>
