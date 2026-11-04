<script setup lang="ts">
/**
 * 一组带 × 的标签 chip：兴趣标签页的「你选的」「根据你的浏览推断」两组共用。
 *
 * × 做什么由调用方决定（取消选择、屏蔽），这里只发出 remove，乐观更新与失败放回也归调用方；
 * 读屏软件听到的 × 说明同样由调用方给，因为两组的意思不一样。
 */
import { useI18n } from '#imports'
import type { ContentTagRef } from '../../features/content/model/content-tag'

defineProps<{
  tags: readonly ContentTagRef[]
  /** 这一组的名字，给读屏软件 */
  label: string
  /** × 的说明，i18n key，参数是 { name } */
  removeLabelKey: string
  testId: string
  /** 整组不能点（整份保存进行中） */
  disabled?: boolean
  /** 正在处理的几个：只让它们不能点，防连点 */
  pending?: readonly string[]
}>()

const emit = defineEmits<{
  remove: [tag: ContentTagRef]
}>()

const { t } = useI18n()
</script>

<template>
  <md-chip-set :data-testid="testId" class="flex flex-wrap gap-2" :aria-label="label">
    <md-input-chip
      v-for="tag in tags"
      :key="tag.id"
      :data-testid="`${testId}-${tag.id}`"
      :label="tag.name"
      :remove-only="true"
      :aria-label-remove="t(removeLabelKey, { name: tag.name })"
      :disabled="disabled || pending?.includes(tag.id) || undefined"
      @remove.prevent="emit('remove', { id: tag.id, name: tag.name })"
    />
  </md-chip-set>
</template>
