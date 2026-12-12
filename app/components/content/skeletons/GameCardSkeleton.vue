<script setup lang="ts">
import ContentCardSummary from '../common/ContentCardSummary.vue'

/**
 * 游戏卡骨架：贴近 [GameCard](../cards/GameCard.vue) 的内嵌 2:1 宽胶囊画框、按需贴底规格条与底部信息结构。
 */
withDefaults(defineProps<{
  ratio?: '16:9' | '1:1' | '4:5'
  plain?: boolean
  hasSpec?: boolean
  hasSummary?: boolean
  hasTags?: boolean
  titleWidthClass?: string
  tagsWidthClass?: string
}>(), {
  ratio: undefined,
  plain: false,
  hasSpec: false,
  hasSummary: true,
  hasTags: true,
  titleWidthClass: 'w-full',
  tagsWidthClass: 'w-1/2'
})
</script>

<template>
  <div
    data-testid="game-card-skeleton"
    class="flex min-w-0 flex-col gap-2 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] p-2 sm:gap-3 sm:p-4"
    aria-hidden="true"
  >
    <template v-if="plain">
      <div
        class="game-card__showcase md3-card-media md3-card--integrated shrink-0"
        :class="{ 'game-card__showcase--with-spec': hasSpec }"
      >
        <div
          data-testid="game-card-skeleton-thumb"
          :class="[
            'ef-shimmer w-full rounded-[var(--md-sys-shape-extra-large)]',
            hasSpec ? 'rounded-b-none' : '',
            ratio === '4:5' ? 'aspect-[4/5]' : ratio === '1:1' ? 'aspect-square' : 'aspect-[2/1]'
          ]"
        />
        <div v-if="hasSpec" data-testid="game-card-skeleton-spec" class="game-card__spec-bar">
          <span class="ef-shimmer h-3 w-12 rounded-[var(--md-sys-shape-extra-large)]" />
          <span class="ef-shimmer ml-auto h-3 w-14 rounded-[var(--md-sys-shape-extra-large)]" />
        </div>
      </div>
      <div
        v-if="ratio !== '4:5'"
        class="flex min-w-0 flex-1 flex-col gap-1.5"
      >
        <div data-testid="game-card-skeleton-title" class="ef-shimmer h-5 rounded-[var(--md-sys-shape-extra-large)]" :class="titleWidthClass" />
        <ContentCardSummary v-if="hasSummary" loading data-testid="game-card-skeleton-summary" />
        <div v-if="hasTags" data-testid="game-card-skeleton-tags" class="ef-shimmer mt-1.5 h-6 rounded-[var(--md-sys-shape-extra-large)]" :class="tagsWidthClass" />
        <div data-testid="game-card-skeleton-meta" class="ef-shimmer mt-auto h-5 w-full rounded-[var(--md-sys-shape-extra-large)]" />
      </div>
    </template>
    <template v-else>
      <div
        class="game-card__showcase md3-card-media md3-card--integrated shrink-0"
        :class="{ 'game-card__showcase--with-spec': hasSpec }"
      >
        <div
          data-testid="game-card-skeleton-thumb"
          :class="[
            'ef-shimmer w-full',
            ratio === '4:5' ? 'aspect-[4/5]' : ratio === '1:1' ? 'aspect-square' : 'aspect-[2/1]'
          ]"
        />
        <div v-if="hasSpec" data-testid="game-card-skeleton-spec" class="game-card__spec-bar">
          <span class="ef-shimmer h-3 w-12 rounded" />
          <span class="ef-shimmer ml-auto h-3 w-14 rounded" />
        </div>
      </div>
      <div
        v-if="ratio !== '4:5'"
        class="flex min-w-0 flex-1 flex-col gap-1.5"
      >
        <div class="ef-shimmer h-5 rounded" :class="titleWidthClass" />
        <ContentCardSummary v-if="hasSummary" loading data-testid="game-card-skeleton-summary" />
        <div v-if="hasTags" class="ef-shimmer mt-1.5 h-6 rounded-full" :class="tagsWidthClass" />
        <div class="flex items-center gap-1.5 pt-1">
          <div class="ef-shimmer size-5 shrink-0 rounded-full" />
          <div class="ef-shimmer h-2.5 min-w-0 flex-1 rounded-full" />
          <div class="ef-shimmer ml-auto h-2.5 w-10 rounded-full" />
        </div>
      </div>
    </template>
  </div>
</template>

<style src="../../../assets/css/game-card.css" />
