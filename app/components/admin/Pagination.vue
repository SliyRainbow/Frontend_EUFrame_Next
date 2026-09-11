<script setup lang="ts">
/**
 * 简洁分页器。
 *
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

<!-- Material Web buttons expose native named icon slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div
    v-if="totalPages > 0"
    class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)] px-4 py-2.5 text-sm text-[var(--md-sys-color-on-surface-variant)]"
  >
    <div>
      {{ t('admin.common.pageInfo', {
        page: modelValue,
        total: totalPages,
        count: totalElements ?? 0
      }) }}
    </div>
    <div class="flex items-center gap-2">
      <md-outlined-button :disabled="!canPrev" @click="go(modelValue - 1)">
        <UIcon slot="icon" name="i-lucide-chevron-left" />
        {{ t('admin.common.prev') }}
      </md-outlined-button>
      <md-outlined-button trailing-icon :disabled="!canNext" @click="go(modelValue + 1)">
        {{ t('admin.common.next') }}
        <UIcon slot="icon" name="i-lucide-chevron-right" />
      </md-outlined-button>
    </div>
  </div>
</template>
