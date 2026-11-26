<script setup lang="ts">
/**
 * 屏蔽商品评价确认弹窗：先呈现目标评价摘要（买家、星级、文字或晒图数），
 * 再提供常见违规理由一键填入与自定义编辑，买家将在自己的订单页看到这段理由。
 */
import { ref, watch } from 'vue'
import { useI18n } from '#imports'
import SmileyText from '../../common/SmileyText.vue'
import EvaluationStars from '../../commerce/EvaluationStars.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import {
  EVALUATION_HIDE_REASON_MAX_LENGTH,
  EVALUATION_HIDE_REASON_PRESETS,
  type ModerationEvaluation
} from '../../../features/commerce/model/evaluation'

const NS = 'admin.evaluations'

const props = withDefaults(defineProps<{
  evaluation: ModerationEvaluation | null
  busy?: boolean
}>(), {
  busy: false
})

const emit = defineEmits<{
  confirm: [reason: string]
  close: []
}>()

const { t } = useI18n()
const reason = ref('')
const shown = ref<ModerationEvaluation | null>(null)

watch(() => props.evaluation, (target) => {
  if (!target) return
  shown.value = target
  reason.value = ''
}, { immediate: true })

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function applyPreset(preset: string) {
  reason.value = t(`${NS}.presets.${preset}`)
}

function submit() {
  const trimmed = reason.value.trim()
  if (!trimmed || props.busy) return
  emit('confirm', trimmed)
}
</script>

<template>
  <ModalDialog
    :open="props.evaluation !== null"
    icon="i-lucide-eye-off"
    :title="t(`${NS}.hideTitle`)"
    max-width="34rem"
    data-testid="admin-evaluations-hide-dialog"
    @close="emit('close')"
  >
    <div v-if="shown" class="grid min-w-0 gap-4">
      <blockquote class="m-0 space-y-1.5 rounded-2xl border border-[var(--md-sys-color-outline-variant)]/55 bg-[var(--md-sys-color-surface-container-low)] px-4 py-3">
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <span class="font-semibold text-[var(--md-sys-color-on-surface)]">
            {{ shown.authorName ?? t(`${NS}.authorUnknown`) }}
            <span class="ml-1 font-normal text-[var(--md-sys-color-on-surface-variant)]">UID {{ shown.authorUserId }}</span>
          </span>
          <EvaluationStars :score="shown.score" />
        </div>
        <p v-if="shown.content" class="m-0 line-clamp-3 whitespace-pre-line break-words text-sm leading-6 text-[var(--md-sys-color-on-surface)]">
          <SmileyText :text="shown.content" />
        </p>
        <p v-else class="m-0 text-xs italic text-[var(--md-sys-color-on-surface-variant)]">
          {{ shown.systemDefault ? t(`${NS}.systemDefaultPlaceholder`) : t(`${NS}.noContent`) }}
        </p>
        <p v-if="shown.imageUrls.length > 0" class="m-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`${NS}.photoCount`, { count: shown.imageUrls.length }) }}
        </p>
      </blockquote>

      <p class="m-0 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t(`${NS}.hideHint`) }}
      </p>

      <div class="space-y-1.5">
        <span class="block text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`${NS}.presetsLabel`) }}
        </span>
        <md-chip-set :aria-label="t(`${NS}.presetsLabel`)">
          <md-assist-chip
            v-for="preset in EVALUATION_HIDE_REASON_PRESETS"
            :key="preset"
            :data-testid="`admin-evaluations-preset-${preset}`"
            :label="t(`${NS}.presets.${preset}`)"
            @click="applyPreset(preset)"
          />
        </md-chip-set>
      </div>

      <md-outlined-text-field
        class="w-full"
        data-testid="admin-evaluations-reason"
        type="textarea"
        :rows="3"
        :label="t(`${NS}.reason`)"
        :supporting-text="t(`${NS}.reasonHint`)"
        :value="reason"
        required
        :maxlength="EVALUATION_HIDE_REASON_MAX_LENGTH"
        @input="reason = valueFromEvent($event)"
      />
    </div>

    <template #actions>
      <md-text-button type="button" @click="emit('close')">
        {{ t('common.cancel') }}
      </md-text-button>
      <md-filled-button
        type="button"
        class="ui-danger-action"
        data-testid="admin-evaluations-hide-confirm"
        :disabled="!reason.trim() || props.busy || undefined"
        @click="submit"
      >
        {{ t(`${NS}.hide`) }}
      </md-filled-button>
    </template>
  </ModalDialog>
</template>
