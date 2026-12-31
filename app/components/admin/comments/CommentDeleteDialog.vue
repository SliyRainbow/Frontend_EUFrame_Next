<script setup lang="ts">
/**
 * 删除评论的确认弹窗：让编辑看清删的是哪条、会不会连带回复，再写下作者会看到的原因。
 * 常见原因可以一键填入，填入后仍可改写。
 */
import { ref, watch } from 'vue'
import { useI18n } from '#imports'
import SmileyText from '../../shared/SmileyText.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import {
  COMMENT_DELETE_REASON_MAX_LENGTH,
  COMMENT_DELETE_REASON_PRESETS,
  repliesRemovedWith,
  type ModerationComment
} from '../../../features/content/model/commentModeration'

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
    <div v-if="shown" class="ui-dialog-form">
      <blockquote class="m-0 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-low)] px-4 py-3">
        <p class="m-0 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
          {{ shown.authorName }}
        </p>
        <p class="m-0 mt-1 line-clamp-4 whitespace-pre-line break-words text-sm leading-6">
          <SmileyText :text="shown.content" />
        </p>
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
      <div class="ui-dialog-field-group">
        <span class="ui-dialog-field-label">{{ t(`${DIALOG}.reason`) }}</span>
        <label class="ui-dialog-field ui-dialog-field--textarea">
          <textarea
            v-model="reason"
            data-testid="comment-delete-reason"
            rows="3"
            required
            :maxlength="COMMENT_DELETE_REASON_MAX_LENGTH"
            :placeholder="t(`${DIALOG}.reason`)"
            class="ui-dialog-field__input"
            :aria-label="t(`${DIALOG}.reason`)"
          />
        </label>
        <p class="ui-dialog-field__hint m-0">
          {{ t(`${DIALOG}.reasonHint`) }}
        </p>
      </div>
    </div>
    <template #actions>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
        {{ t('admin.common.cancel') }}
      </button>
      <button
        type="button"
        data-testid="comment-delete-confirm"
        class="ui-dialog-btn ui-dialog-btn--danger"
        :disabled="busy || !reason.trim()"
        @click="confirm"
      >
        {{ t(`${DIALOG}.confirm`) }}
      </button>
    </template>
  </ModalDialog>
</template>
