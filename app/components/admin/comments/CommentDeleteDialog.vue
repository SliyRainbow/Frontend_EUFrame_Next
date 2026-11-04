<script setup lang="ts">
/**
 * 删除评论的确认弹窗：让编辑看清删的是哪条、会不会连带回复，再写下作者会看到的原因。
 * 常见原因可以一键填入，填入后仍可改写。
 */
import { ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import {
  COMMENT_DELETE_REASON_MAX_LENGTH,
  COMMENT_DELETE_REASON_PRESETS,
  repliesRemovedWith,
  type ModerationComment
} from '../../../features/content/model/comment-moderation'

const DIALOG = 'admin.comments.deleteDialog'

const props = withDefaults(defineProps<{
  /** 要删的评论；null 时弹窗关闭 */
  comment: ModerationComment | null
  busy?: boolean
}>(), { busy: false })

const emit = defineEmits<{ confirm: [reason: string], close: [] }>()

const { t } = useI18n()
const reason = ref('')
/** 关闭动画期间弹窗仍显示刚才那条评论 */
const shown = ref<ModerationComment | null>(null)

watch(() => props.comment, (comment) => {
  if (!comment) return
  shown.value = comment
  reason.value = ''
}, { immediate: true })

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function fillPreset(preset: string) {
  reason.value = t(`${DIALOG}.presets.${preset}`)
}

function confirm() {
  const trimmed = reason.value.trim()
  if (!trimmed || props.busy) return
  emit('confirm', trimmed)
}
</script>

<template>
  <ModalDialog
    :open="comment !== null" data-testid="comment-delete-dialog" icon="i-lucide-trash-2"
    :title="t(`${DIALOG}.title`)" max-width="32rem" @close="emit('close')"
  >
    <div v-if="shown" class="grid min-w-0 gap-4">
      <blockquote class="m-0 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-low)] px-4 py-3">
        <p class="m-0 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">{{ shown.authorName }}</p>
        <p class="m-0 mt-1 line-clamp-4 whitespace-pre-line break-words text-sm">{{ shown.content }}</p>
      </blockquote>
      <p
        v-if="repliesRemovedWith(shown) > 0" data-testid="comment-delete-replies"
        class="m-0 flex items-start gap-2 text-sm text-[var(--md-sys-color-error)]"
      >
        <UIcon name="i-lucide-triangle-alert" class="mt-0.5 size-4 shrink-0" />
        {{ t(`${DIALOG}.withReplies`, { count: repliesRemovedWith(shown) }) }}
      </p>
      <md-chip-set :aria-label="t(`${DIALOG}.presetsLabel`)">
        <md-assist-chip
          v-for="preset in COMMENT_DELETE_REASON_PRESETS" :key="preset" :data-preset="preset"
          :label="t(`${DIALOG}.presets.${preset}`)" @click="fillPreset(preset)"
        />
      </md-chip-set>
      <md-outlined-text-field
        data-testid="comment-delete-reason" type="textarea" :label="t(`${DIALOG}.reason`)" required :rows="3"
        :maxlength="COMMENT_DELETE_REASON_MAX_LENGTH" :value="reason" :supporting-text="t(`${DIALOG}.reasonHint`)"
        @input="reason = valueFromEvent($event)"
      />
    </div>
    <template #actions>
      <md-text-button @click="emit('close')">{{ t('admin.common.cancel') }}</md-text-button>
      <md-filled-button
        data-testid="comment-delete-confirm" class="comment-delete-dialog__danger"
        :disabled="busy || !reason.trim()" @click="confirm"
      >
        {{ t(`${DIALOG}.confirm`) }}
      </md-filled-button>
    </template>
  </ModalDialog>
</template>

<style scoped>
.comment-delete-dialog__danger { --md-filled-button-container-color:var(--md-sys-color-error); --md-filled-button-label-text-color:var(--md-sys-color-on-error); }
</style>
