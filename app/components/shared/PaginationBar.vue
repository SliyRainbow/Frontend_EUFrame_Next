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
import { useMaterialWebGroups } from '../../composables/ui/useMaterialWebGroups'
import UIcon from '../ui/UIcon.vue'

const props = withDefaults(defineProps<{
  current: number
  totalPages: number
  totalElements?: number
  disabled?: boolean
  /** 嵌在卡片底栏内时省去独立灰底容器与多余内边距，与宿主卡片融为一体 */
  embedded?: boolean
}>(), {
  totalElements: 0,
  disabled: false,
  embedded: false
})

const emit = defineEmits<{ change: [page: number] }>()

const { t } = useI18n()
useMaterialWebGroups(['outlined-button'], () => props.totalPages > 0)

const canPrev = computed(() => !props.disabled && props.current > 1)
const canNext = computed(() => !props.disabled && props.current < props.totalPages)

const infoLabel = computed(() => t('common.pagination.info', {
  page: props.current,
  total: Math.max(props.totalPages, 1),
  count: props.totalElements
}))

function go(page: number) {
  if (props.disabled) return
  if (page < 1 || page > props.totalPages) return
  if (page === props.current) return
  emit('change', page)
}
</script>

<!-- Material Web uses native named slots. -->
<template>
  <nav
    v-if="totalPages > 0"
    data-testid="pagination-bar"
    :aria-label="t('common.pagination.label')"
    :aria-busy="disabled || undefined"
    class="ui-pagination-bar"
    :class="{ 'ui-pagination-bar--embedded': embedded }"
  >
    <span class="min-w-0 break-words text-xs font-medium leading-6 text-[var(--md-sys-color-on-surface-variant)] sm:text-sm">{{ infoLabel }}</span>
    <div class="flex shrink-0 items-center gap-2">
      <md-outlined-button :disabled="!canPrev || undefined" @click="go(current - 1)">
        <UIcon slot="icon" name="i-lucide-chevron-left" />{{ t('common.pagination.prev') }}
      </md-outlined-button>
      <md-outlined-button trailing-icon :disabled="!canNext || undefined" @click="go(current + 1)">
        {{ t('common.pagination.next') }}<UIcon slot="icon" name="i-lucide-chevron-right" />
      </md-outlined-button>
    </div>
  </nav>
</template>
