<script setup lang="ts">
/**
 * Spring Page 风格分页器。
 *
 * 后端的 SpringPage<T>.number 是 0-indexed，但本组件对外用 1-indexed
 * （和人类直觉一致）；调用方在用 useWallet 等 composable 时也按 1-indexed。
 *
 * 极简设计：上一页 / 下一页 + "第 N/M 页" 文案。不画一长串数字按钮——
 * 可以避免页码很多时溢出和移动端难点击。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'

const props = withDefaults(defineProps<{
  current: number
  totalPages: number
  totalElements?: number
  disabled?: boolean
}>(), {
  totalElements: 0,
  disabled: false
})

const emit = defineEmits<{ change: [page: number] }>()

const { t } = useI18n()

const canPrev = computed(() => !props.disabled && props.current > 1)
const canNext = computed(() => !props.disabled && props.current < props.totalPages)

const infoLabel = computed(() => t('common.pagination.info', {
  page: props.current,
  total: Math.max(props.totalPages, 1),
  count: props.totalElements
}))

function go(page: number) {
  if (page < 1 || page > props.totalPages) return
  if (page === props.current) return
  emit('change', page)
}
</script>

<template>
  <nav data-testid="pagination-bar" class="flex items-center justify-between gap-3 text-sm">
    <span class="text-slate-500 dark:text-slate-400">{{ infoLabel }}</span>
    <div class="flex items-center gap-2">
      <button
        type="button"
        :disabled="!canPrev"
        class="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
        @click="go(current - 1)"
      >
        <UIcon name="i-lucide-chevron-left" class="size-4" />
        {{ t('common.pagination.prev') }}
      </button>
      <button
        type="button"
        :disabled="!canNext"
        class="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
        @click="go(current + 1)"
      >
        {{ t('common.pagination.next') }}
        <UIcon name="i-lucide-chevron-right" class="size-4" />
      </button>
    </div>
  </nav>
</template>
