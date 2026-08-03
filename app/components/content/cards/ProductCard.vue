<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { ProductCardData } from '../../../types/content-cards'

const props = defineProps<{ data: ProductCardData }>()
const { t } = useI18n()

const badgeLabel = computed(() => {
  if (props.data.badge === 'new')  return t('pages.market.tabs.new')
  if (props.data.badge === 'sale') return t('pages.market.tabs.sale')
  return ''
})

const thumbStyle = computed(() => {
  const h = props.data.thumbHue
  return { background: `linear-gradient(135deg, hsl(${h} 70% 78%) 0%, hsl(${(h + 30) % 360} 70% 88%) 100%)` }
})
</script>

<template>
  <article class="md3-card overflow-hidden rounded-[var(--md-sys-shape-extra-large)] border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div class="md3-card-media relative aspect-square w-full" :style="thumbStyle">
      <span
        v-if="data.badge"
        data-testid="product-card-badge"
        class="absolute left-2 top-2 rounded-md bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white"
      >
        {{ badgeLabel }}
      </span>
    </div>
    <div class="space-y-1 p-3">
      <h2 data-testid="product-card-name" class="line-clamp-2 text-sm font-bold text-slate-900 dark:text-slate-100">
        {{ data.name }}
      </h2>
      <div class="flex items-center justify-between">
        <span data-testid="product-card-price" class="text-sm font-bold text-blue-600">{{ data.price }}</span>
        <span data-testid="product-card-sold" class="text-xs text-slate-400">{{ t('pages.market.soldCount', { count: data.sold }) }}</span>
      </div>
    </div>
  </article>
</template>
