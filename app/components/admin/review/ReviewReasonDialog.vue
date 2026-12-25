<script setup lang="ts">
/**
 * 驳回、下架退回、删除共用的原因弹窗：选原因分类、写给作者的原因（必填，作者会在通知里看到）。
 * 内部备注在审核台上另写，不经过这里。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import { MODERATION_REASON_CODES, type ModerationAction, type ModerationReason } from '../../../features/content/model/review'

const MAX_REASON_LENGTH = 500
const DIALOG = 'admin.content.review.reasonDialog'
const ICONS: Record<ModerationAction, string> = { reject: 'i-lucide-circle-x', takeDown: 'i-lucide-archive-restore', delete: 'i-lucide-trash-2' }

const props = withDefaults(defineProps<{
  /** 要做的处置；null 时弹窗关闭 */
  action: ModerationAction | null
  /** 稿件标题，写进提示里让审核员确认对象 */
  subjectTitle?: string
  /** 驳回的是修订稿：提示线上版本不受影响 */
  revision?: boolean
  /** 审核员在正文审阅中预标记的问题位置（如问题章节），打开驳回框时自动作为原因前缀填入 */
  initialReason?: string
  busy?: boolean
}>(), { subjectTitle: '', revision: false, initialReason: '', busy: false })

const emit = defineEmits<{ confirm: [reason: ModerationReason], close: [] }>()

const { t } = useI18n()
const reasonCode = ref('')
const reason = ref('')
/** 关闭动画期间弹窗仍显示刚才那一种处置的文案 */
const shown = ref<ModerationAction>('reject')

const codes = computed(() => MODERATION_REASON_CODES[shown.value])
const hintKey = computed(() => shown.value === 'reject' && props.revision ? 'rejectRevision' : shown.value)

watch(() => props.action, (action) => {
  if (!action) return
  shown.value = action
  reasonCode.value = MODERATION_REASON_CODES[action][0] ?? ''
  reason.value = props.initialReason || ''
}, { immediate: true })

function selectReasonCode(event: Event) {
  reasonCode.value = (event.target as EventTarget & { value?: string }).value ?? ''
}

function confirm() {
  const trimmed = reason.value.trim()
  if (!trimmed || !reasonCode.value || props.busy) return
  emit('confirm', { reasonCode: reasonCode.value, reason: trimmed })
}
</script>

<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <ModalDialog
    :open="action !== null" data-testid="review-reason-dialog" :icon="ICONS[shown]"
    :title="t(`${DIALOG}.${shown}.title`)" max-width="32rem" @close="emit('close')"
  >
    <div class="ui-dialog-form">
      <p class="ui-dialog-lead">
        {{ t(`${DIALOG}.${hintKey}.hint`, { title: subjectTitle }) }}
      </p>
      <md-outlined-select
        class="w-full"
        menu-positioning="fixed"
        data-testid="review-reason-code"
        :label="t(`${DIALOG}.category`)"
        :value="reasonCode"
        :disabled="busy || undefined"
        @change="selectReasonCode"
      >
        <md-select-option v-for="code in codes" :key="code" :value="code">
          <div slot="headline">{{ t(`${DIALOG}.codes.${code}`) }}</div>
        </md-select-option>
      </md-outlined-select>
      <div class="ui-dialog-field-group">
        <span class="ui-dialog-field-label">{{ t(`${DIALOG}.reason`) }}</span>
        <label class="ui-dialog-field ui-dialog-field--textarea">
          <textarea
            v-model="reason"
            data-testid="review-reason-text"
            rows="4"
            required
            :maxlength="MAX_REASON_LENGTH"
            :placeholder="t(`${DIALOG}.reasonPlaceholder`)"
            class="ui-dialog-field__input"
            :aria-label="t(`${DIALOG}.reason`)"
          />
        </label>
      </div>
    </div>
    <template #actions>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">{{ t(`${DIALOG}.cancel`) }}</button>
      <button
        type="button"
        data-testid="review-reason-confirm"
        :class="['ui-dialog-btn', shown !== 'reject' ? 'ui-dialog-btn--danger' : 'ui-dialog-btn--primary']"
        :disabled="busy || !reason.trim()"
        @click="confirm"
      >
        {{ t(`${DIALOG}.${shown}.confirm`) }}
      </button>
    </template>
  </ModalDialog>
</template>
