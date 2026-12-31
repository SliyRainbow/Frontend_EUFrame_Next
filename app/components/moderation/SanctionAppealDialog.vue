<script setup lang="ts">
/**
 * 处罚申诉弹窗：展示当前申诉的处罚摘要 + 必填申诉理由（最多 500 字）。
 * 每次打开重置输入，防止残留上次草稿。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import FormField from '../ui/FormField.vue'
import ModalDialog from '../ui/ModalDialog.vue'

const MAX_APPEAL_REASON_LENGTH = 500

const props = defineProps<{
  open: boolean
  submitting?: boolean
  sanctionSummary?: string
  errorMessage?: string | null
}>()

const emit = defineEmits<{
  (e: 'submit', reason: string): void
  (e: 'close'): void
}>()

const { t } = useI18n()
const reason = ref('')

const trimmedReason = computed(() => reason.value.trim())
const canSubmit = computed(() => trimmedReason.value.length > 0 && trimmedReason.value.length <= MAX_APPEAL_REASON_LENGTH && !props.submitting)

watch(() => props.open, (open) => {
  if (open) {
    reason.value = ''
  }
})

function handleSubmit() {
  if (!canSubmit.value) return
  emit('submit', trimmedReason.value)
}
</script>

<template>
  <ModalDialog
    :open="open"
    data-testid="sanction-appeal-dialog"
    icon="i-lucide-scale"
    :title="t('account.moderation.appeal.dialogTitle')"
    max-width="28rem"
    @close="emit('close')"
  >
    <div class="ui-dialog-form">
      <p class="ui-dialog-lead">
        {{ t('account.moderation.appeal.dialogLead') }}
      </p>

      <p
        v-if="sanctionSummary"
        data-testid="sanction-appeal-summary"
        class="rounded-xl bg-[var(--md-sys-color-surface-container)] px-3 py-2 text-xs text-[var(--md-sys-color-on-surface-variant)]"
      >
        {{ sanctionSummary }}
      </p>

      <FormField v-slot="{ id, describedBy }" :label="t('account.moderation.appeal.reasonLabel')" sr-only>
        <div class="ui-dialog-field ui-dialog-field--textarea">
          <textarea
            :id="id"
            v-model="reason"
            data-testid="sanction-appeal-reason"
            rows="4"
            :maxlength="MAX_APPEAL_REASON_LENGTH"
            :placeholder="t('account.moderation.appeal.placeholder')"
            :aria-describedby="describedBy"
            :disabled="submitting"
            class="ui-dialog-field__input"
          />
        </div>
      </FormField>

      <div class="flex items-center justify-between gap-2 text-xs">
        <p
          v-if="errorMessage"
          data-testid="sanction-appeal-error"
          role="alert"
          class="m-0 text-[var(--md-sys-color-error)]"
        >
          {{ errorMessage }}
        </p>
        <span v-else />
        <span class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('account.moderation.appeal.charCount', { count: reason.length }) }}
        </span>
      </div>
    </div>

    <template #actions>
      <button
        type="button"
        data-testid="sanction-appeal-cancel"
        class="ui-dialog-btn ui-dialog-btn--text"
        :disabled="submitting"
        @click="emit('close')"
      >
        {{ t('account.moderation.appeal.cancel') }}
      </button>
      <button
        type="button"
        data-testid="sanction-appeal-submit"
        :disabled="!canSubmit"
        class="ui-dialog-btn ui-dialog-btn--primary"
        @click="handleSubmit"
      >
        {{ submitting ? t('account.moderation.appeal.submitting') : t('account.moderation.appeal.submit') }}
      </button>
    </template>
  </ModalDialog>
</template>
