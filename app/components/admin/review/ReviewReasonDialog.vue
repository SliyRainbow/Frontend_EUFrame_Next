<script setup lang="ts">
/**
 * 驳回、下架退回、删除共用的原因弹窗：选原因分类、写给作者的原因（必填，作者会在通知里看到）。
 * 内部备注在审核台上另写，不经过这里。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import { MODERATION_REASON_CODES, type ModerationAction, type ModerationReason } from '../../../features/content/model/content-review'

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
  busy?: boolean
}>(), { subjectTitle: '', revision: false, busy: false })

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
  reason.value = ''
}, { immediate: true })

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function confirm() {
  const trimmed = reason.value.trim()
  if (!trimmed || !reasonCode.value || props.busy) return
  emit('confirm', { reasonCode: reasonCode.value, reason: trimmed })
}
</script>

<!-- Material Web components use native named slots; Vue's deprecated slot-attribute rule only targets Vue components. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <ModalDialog
    :open="action !== null" data-testid="review-reason-dialog" :icon="ICONS[shown]"
    :title="t(`${DIALOG}.${shown}.title`)" max-width="32rem" @close="emit('close')"
  >
    <div class="grid min-w-0 gap-5">
      <p class="m-0 text-sm text-[var(--md-sys-color-on-surface-variant)]">
        {{ t(`${DIALOG}.${hintKey}.hint`, { title: subjectTitle }) }}
      </p>
      <md-outlined-select
        data-testid="review-reason-code" :label="t(`${DIALOG}.category`)" :value="reasonCode" menu-positioning="fixed"
        @change="reasonCode = valueFromEvent($event)"
      >
        <md-select-option v-for="code in codes" :key="code" :value="code">
          <div slot="headline">{{ t(`${DIALOG}.codes.${code}`) }}</div>
        </md-select-option>
      </md-outlined-select>
      <md-outlined-text-field
        data-testid="review-reason-text" type="textarea" :label="t(`${DIALOG}.reason`)" required :rows="4" :maxlength="MAX_REASON_LENGTH"
        :value="reason" :placeholder="t(`${DIALOG}.reasonPlaceholder`)" @input="reason = valueFromEvent($event)"
      />
    </div>
    <template #actions>
      <md-text-button @click="emit('close')">{{ t(`${DIALOG}.cancel`) }}</md-text-button>
      <md-filled-button
        data-testid="review-reason-confirm" :class="{ 'review-reason-dialog__danger': shown !== 'reject' }"
        :disabled="busy || !reason.trim()" @click="confirm"
      >
        {{ t(`${DIALOG}.${shown}.confirm`) }}
      </md-filled-button>
    </template>
  </ModalDialog>
</template>

<style scoped>
.review-reason-dialog__danger { --md-filled-button-container-color:var(--md-sys-color-error); --md-filled-button-label-text-color:var(--md-sys-color-on-error); }
</style>
