<script setup lang="ts">
/**
 * 挑兴趣的弹窗（兴趣标签页的「选择兴趣」）：先挑好再一次保存，点取消就什么都不改。
 *
 * 可选项可能有几十个，放在弹窗里，兴趣标签页平时只列出他已经选的。
 * 每次打开都从他现在选的开始；已经不在可选项里的旧兴趣排在后面、显示为选中，可以点掉（见 useInterestSelection）。
 */
import { watch } from 'vue'
import { useI18n } from '#imports'
import InterestPicker from './InterestPicker.vue'
import ModalDialog from '../ui/ModalDialog.vue'
import { useInterestSelection } from '../../composables/recommendation/useInterestSelection'
import { MAX_DECLARED_INTERESTS, type InterestOverview } from '../../features/recommendation/model/recommendation'

const props = defineProps<{
  open: boolean
  overview: InterestOverview
  saving: boolean
}>()

const emit = defineEmits<{
  close: []
  save: [tagIds: string[]]
}>()

const { t } = useI18n()
const { selected, options, full, reset, toggle } = useInterestSelection(() => props.overview)

// 上次挑了一半点了取消的，不留到这次
watch(() => props.open, (open) => {
  if (open) reset()
})
</script>

<template>
  <ModalDialog
    :open="open"
    data-testid="interest-selection-dialog"
    icon="i-lucide-sparkles"
    :title="t('recommendation.interests.choose')"
    max-width="36rem"
    @close="emit('close')"
  >
    <p class="ui-dialog-lead">
      {{ t('recommendation.interests.chooseHint', { max: MAX_DECLARED_INTERESTS }) }}
    </p>
    <InterestPicker
      test-id="interest-selection-options"
      :options="options"
      :disabled="saving"
      @toggle="toggle"
    />
    <template #actions>
      <span data-testid="interest-selection-count" class="mr-auto self-center text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ full ? t('recommendation.interests.full', { max: MAX_DECLARED_INTERESTS }) : t('recommendation.interests.selected', { count: selected.length }) }}
      </span>
      <button type="button" data-testid="interest-selection-cancel" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
        {{ t('common.cancel') }}
      </button>
      <button
        type="button"
        data-testid="interest-selection-save"
        :disabled="saving"
        class="ui-dialog-btn ui-dialog-btn--primary"
        @click="emit('save', [...selected])"
      >
        {{ t('common.save') }}
      </button>
    </template>
  </ModalDialog>
</template>
