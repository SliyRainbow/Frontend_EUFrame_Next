<script setup lang="ts">
/**
 * 可选兴趣的一组筛选 chip：首页的兴趣引导和兴趣标签页的「选择兴趣」弹窗共用。
 *
 * 选中状态完全由调用方给（受控）：点击时阻止 md-filter-chip 自己翻转，只发出 toggle，
 * 保存失败要改回时界面才不会和数据对不上。
 */
import { useI18n } from '#imports'
import { useMaterialWebGroups } from '../../composables/ui/useMaterialWebGroups'
import type { InterestOption } from '../../features/recommendation/model/recommendation'

defineProps<{
  options: InterestOption[]
  /** 保存期间整组不能点 */
  disabled?: boolean
  testId?: string
}>()

const emit = defineEmits<{
  toggle: [tagId: string]
}>()

const { t } = useI18n()
useMaterialWebGroups(['chips'])
</script>

<template>
  <md-chip-set
    :data-testid="testId ?? 'interest-picker'"
    class="flex flex-wrap gap-2"
    :aria-label="t('recommendation.interests.pickerLabel')"
  >
    <md-filter-chip
      v-for="option in options"
      :key="option.id"
      :data-testid="`interest-option-${option.id}`"
      :label="option.name"
      :selected="option.selected || undefined"
      :disabled="disabled || undefined"
      @click.prevent="emit('toggle', option.id)"
    />
  </md-chip-set>
</template>
