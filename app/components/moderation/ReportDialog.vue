<script setup lang="ts">
/**
 * 站内通用举报弹窗：原因单选（与后端白名单一致）+ 选填补充说明。
 * 作品、帖子、回复、评论、用户共用；调用方只负责拿到 payload 后带上 targetType 提交。
 */
import { ref, watch } from 'vue'
import { useI18n } from '#imports'
import FormField from '../ui/FormField.vue'
import ModalDialog from '../ui/ModalDialog.vue'
import { REPORT_REASONS, type ReportReason } from '../../features/moderation/api/reports'

const props = defineProps<{
  open: boolean
  submitting?: boolean
  /** 被举报对象的一句话说明，让用户确认举报的是哪一条；缺省则不显示。 */
  targetLabel?: string
}>()

const emit = defineEmits<{
  (e: 'submit', payload: { reason: ReportReason, detail: string }): void
  (e: 'close'): void
}>()

const { t } = useI18n()
const reason = ref<ReportReason>('SPAM')
const detail = ref('')

// 每次重新打开都回到默认选项，避免残留上一次的输入
watch(() => props.open, (open) => {
  if (open) {
    reason.value = 'SPAM'
    detail.value = ''
  }
})
</script>

<template>
  <ModalDialog
    :open="open"
    data-testid="report-dialog"
    icon="i-lucide-flag"
    :title="t('report.title')"
    max-width="26rem"
    @close="emit('close')"
  >
    <div class="ui-dialog-form">
      <p v-if="targetLabel" class="ui-dialog-lead truncate">
        {{ targetLabel }}
      </p>

      <div class="flex flex-col gap-2">
        <p class="ui-dialog-field-label m-0">
          {{ t('report.reasonLabel') }}
        </p>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="key in REPORT_REASONS"
            :key="key"
            type="button"
            :data-testid="`report-reason-${key}`"
            :aria-pressed="reason === key"
            :class="[
              'rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors',
              reason === key
                ? 'bg-[var(--md-sys-color-primary)] font-semibold text-[var(--md-sys-color-on-primary)]'
                : 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)]'
            ]"
            @click="reason = key"
          >
            {{ t(`report.reasons.${key}`) }}
          </button>
        </div>
      </div>

      <FormField v-slot="{ id, describedBy }" :label="t('report.detailPlaceholder')" sr-only>
        <div class="ui-dialog-field ui-dialog-field--textarea">
          <textarea
            :id="id"
            v-model="detail"
            data-testid="report-detail"
            rows="3"
            maxlength="500"
            :placeholder="t('report.detailPlaceholder')"
            :aria-describedby="describedBy"
            class="ui-dialog-field__input"
          />
        </div>
      </FormField>
    </div>

    <template #actions>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
        {{ t('report.cancel') }}
      </button>
      <button
        type="button"
        data-testid="report-submit"
        :disabled="submitting"
        class="ui-dialog-btn ui-dialog-btn--primary"
        @click="emit('submit', { reason, detail: detail.trim() })"
      >
        {{ t('report.submit') }}
      </button>
    </template>
  </ModalDialog>
</template>
