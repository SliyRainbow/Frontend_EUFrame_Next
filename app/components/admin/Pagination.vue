<script setup lang="ts">
/**
 * 简洁分页器。
 *
 * 后端 SpringPage.number 是 0-indexed，但本组件 v-model 走 1-indexed
 * （UI 友好 + 与 admin services 的 `page` 入参一致）。父组件如果直接
 * 拿 SpringPage 数据，记得 +1 再传进来。
 *
 * 仅暴露最小必要按钮：上一页 / 下一页 + 页码标签；admin 列表不需要
 * "跳转到指定页"那套复杂控件。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'

const props = defineProps<{
  /** 1-indexed */
  modelValue: number
  totalPages: number
  totalElements?: number
  disabled?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: number]
}>()

const { t } = useI18n()

const canPrev = computed(() => !props.disabled && props.modelValue > 1)
const canNext = computed(() => !props.disabled && props.modelValue < props.totalPages)

function go(page: number) {
  if (page < 1 || page > props.totalPages) return
  emit('update:modelValue', page)
}
</script>

<template>
  <div
    v-if="totalPages > 0"
    class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white px-4 py-2.5 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
  >
    <div>
      {{ t('admin.common.pageInfo', {
        page: modelValue,
        total: totalPages,
        count: totalElements ?? 0
      }) }}
    </div>
    <div class="flex items-center gap-2">
      <button
        type="button"
        class="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        :disabled="!canPrev"
        @click="go(modelValue - 1)"
      >
        <UIcon name="i-lucide-chevron-left" class="size-3.5" />
        {{ t('admin.common.prev') }}
      </button>
      <button
        type="button"
        class="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        :disabled="!canNext"
        @click="go(modelValue + 1)"
      >
        {{ t('admin.common.next') }}
        <UIcon name="i-lucide-chevron-right" class="size-3.5" />
      </button>
    </div>
  </div>
</template>
