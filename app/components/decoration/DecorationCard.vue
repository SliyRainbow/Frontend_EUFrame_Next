<script setup lang="ts">
/**
 * 商城与衣柜里的一格：装扮的样子、名字、一行说明（标价或有效期）、角上一枚状态，
 * 按钮由使用方放进默认插槽——商城放「购买 / 续费 / 试看」，衣柜放「穿上 / 卸下 / 续费」。
 */
import DecorationPreview from './DecorationPreview.vue'
import type { DecorationItem } from '../../features/decoration/model/decoration'

export type DecorationCardBadgeTone = 'primary' | 'muted' | 'warning'

defineProps<{
  item: DecorationItem
  /** 名字下面那一行：标价或有效期 */
  meta: string
  badge?: { text: string, tone: DecorationCardBadgeTone } | null
  avatarUrl?: string | null
  nickname?: string | null
}>()

const BADGE_TONES: Record<DecorationCardBadgeTone, string> = {
  primary: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]',
  muted: 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]',
  warning: 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]'
}
</script>

<template>
  <article
    data-testid="decoration-card"
    :data-item-id="item.id"
    class="flex flex-col overflow-hidden rounded-[var(--ef-card-radius-xl)] bg-[var(--ef-content-card-surface)]"
  >
    <div class="relative grid h-32 place-items-center bg-[var(--ef-content-card-media)]">
      <DecorationPreview :item="item" :avatar-url="avatarUrl" :nickname="nickname" />
      <span
        v-if="badge"
        data-testid="decoration-card-badge"
        :class="['absolute right-2 top-2 rounded-full px-2 py-0.5 text-xs font-medium', BADGE_TONES[badge.tone]]"
      >{{ badge.text }}</span>
    </div>
    <div class="flex flex-1 flex-col gap-1 p-3">
      <h3 class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ item.name }}
      </h3>
      <p data-testid="decoration-card-meta" class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
        {{ meta }}
      </p>
      <p v-if="item.description" class="line-clamp-2 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ item.description }}
      </p>
      <div class="mt-auto flex flex-wrap items-center gap-1 pt-2">
        <slot />
      </div>
    </div>
  </article>
</template>
