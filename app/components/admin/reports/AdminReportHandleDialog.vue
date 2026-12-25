<script setup lang="ts">
/**
 * 举报中心受理确认弹窗组件：
 * 承载被举报内容预览、联动处置开关、作者禁言时长选择以及同目标重复举报一键并案勾选。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import SmileyText from '../../shared/SmileyText.vue'
import StatusBadge from '../../ui/StatusBadge.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import { MUTE_DURATION_OPTIONS } from '../../../features/moderation/api/sanctionAdmin'
import type { AdminReportItem } from '../../../features/moderation/api/reportAdmin'
import type { ReportTargetType } from '../../../features/moderation/api/reports'

export type ReportTargetAction = 'deleteComment' | 'deleteReply' | 'takeDownTopic'

const TARGET_ACTIONS: Partial<Record<ReportTargetType, ReportTargetAction>> = {
  COMMENT: 'deleteComment',
  REPLY: 'deleteReply',
  TOPIC: 'takeDownTopic'
}

const props = defineProps<{
  handling: { report: AdminReportItem, action: 'resolve' | 'dismiss' } | null
  siblingCount: number
  busy: boolean
  note: string
  actOnTarget: boolean
  muteAuthor: boolean
  muteDays: number | null
  resolveSiblings: boolean
}>()

const emit = defineEmits<{
  close: []
  confirm: []
  'update:note': [value: string]
  'update:actOnTarget': [value: boolean]
  'update:muteAuthor': [value: boolean]
  'update:muteDays': [value: number | null]
  'update:resolveSiblings': [value: boolean]
}>()

const { t } = useI18n()

const canMuteAuthor = computed(() => {
  const target = props.handling
  if (!target || target.action !== 'resolve') return false
  return Boolean(target.report.targetAuthorId) && !target.report.targetAuthorMuted
})

const targetAction = computed<ReportTargetAction | null>(() => {
  const target = props.handling
  if (!target || target.action !== 'resolve' || target.report.targetMissing) return null
  return TARGET_ACTIONS[target.report.targetType] ?? null
})

const reviewDeskLink = computed(() => {
  const target = props.handling
  if (!target || target.action !== 'resolve' || target.report.targetMissing || target.report.targetType !== 'ARTICLE') return ''
  return `/admin/content?review=${encodeURIComponent(target.report.targetId)}`
})

const noteRequired = computed(() =>
  (props.actOnTarget && targetAction.value !== null) || (props.muteAuthor && canMuteAuthor.value)
)

function muteDurationLabel(days: number | null): string {
  return days === null ? t('admin.sanctions.duration.forever') : t('admin.sanctions.duration.days', { count: days })
}

function pickMuteDays(next: number | null, event: Event) {
  const chip = event.currentTarget as HTMLElement & { selected?: boolean }
  if (props.muteDays === next) {
    chip.selected = true
    return
  }
  emit('update:muteDays', next)
}
</script>

<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <ModalDialog
    :open="handling !== null"
    data-testid="admin-report-dialog"
    icon="i-lucide-flag"
    max-width="34rem"
    :title="t('admin.reports.handleTitle')"
    @close="emit('close')"
  >
    <div class="ui-dialog-form">
      <div v-if="handling" class="space-y-2.5 rounded-xl bg-[var(--md-sys-color-surface-container)] p-3 text-xs">
        <div class="flex flex-wrap items-center gap-2">
          <StatusBadge size="sm" tone="neutral" :label="t(`admin.reports.targetType.${handling.report.targetType}`)" />
          <StatusBadge size="sm" tone="warning" :label="t(`admin.reports.reasons.${handling.report.reason}`)" />
          <NuxtLink
            v-if="handling.report.targetAuthorId"
            :to="`/admin/users/${handling.report.targetAuthorId}`"
            target="_blank"
            class="admin-entity-chip ml-auto"
          >
            <UIcon name="i-lucide-user-round" class="size-3.5 shrink-0 opacity-75" />
            <span>{{ handling.report.targetAuthorName || `UID ${handling.report.targetAuthorId}` }}</span>
            <UIcon name="i-lucide-arrow-up-right" class="size-3 shrink-0 opacity-65" />
          </NuxtLink>
        </div>
        <p class="m-0 max-h-28 overflow-y-auto whitespace-pre-line break-words text-sm leading-6 text-[var(--md-sys-color-on-surface)]">
          <SmileyText v-if="handling.report.targetExcerpt" :text="handling.report.targetExcerpt" />
          <template v-else>{{ t('admin.reports.targetMissing') }}</template>
        </p>
        <p v-if="handling.report.detail" class="m-0 rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-2.5 py-2 whitespace-pre-line break-words text-[var(--md-sys-color-on-surface-variant)]">
          {{ handling.report.detail }}
        </p>
      </div>

      <div
        v-if="targetAction"
        data-testid="admin-report-target-action"
        class="rounded-xl bg-[var(--md-sys-color-surface-container)] p-3"
      >
        <label class="flex items-center gap-2 text-sm">
          <md-checkbox
            data-testid="admin-report-target-toggle"
            :checked="actOnTarget"
            @change="emit('update:actOnTarget', !actOnTarget)"
          />
          <span>{{ t(`admin.reports.targetActions.${targetAction}.label`) }}</span>
        </label>
        <p class="m-0 mt-1 pl-9 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`admin.reports.targetActions.${targetAction}.hint`) }}
        </p>
      </div>
      <p v-else-if="reviewDeskLink" class="m-0 flex items-center justify-between gap-2 text-sm">
        <span class="text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.reports.articleHint') }}</span>
        <a data-testid="admin-report-review-desk" :href="reviewDeskLink" target="_blank" class="ui-dialog-btn ui-dialog-btn--tonal !h-8 !px-3 !text-xs">
          {{ t('admin.reports.openReviewDesk') }}
        </a>
      </p>

      <div
        v-if="siblingCount > 0"
        data-testid="admin-report-batch-siblings"
        class="rounded-xl bg-[var(--md-sys-color-surface-container)] p-3"
      >
        <label class="flex items-center gap-2 text-sm">
          <md-checkbox
            :checked="resolveSiblings"
            @change="emit('update:resolveSiblings', !resolveSiblings)"
          />
          <span>{{ t('admin.reports.batchResolveSiblings', { count: siblingCount }) }}</span>
        </label>
      </div>

      <div class="ui-dialog-field-group">
        <span class="ui-dialog-field-label">{{ noteRequired ? t('admin.reports.noteRequired') : t('admin.reports.notePlaceholder') }}</span>
        <label class="ui-dialog-field ui-dialog-field--textarea">
          <textarea
            :value="note"
            data-testid="admin-report-note"
            rows="3"
            :required="noteRequired"
            :maxlength="500"
            :placeholder="noteRequired ? t('admin.reports.noteRequired') : t('admin.reports.notePlaceholder')"
            class="ui-dialog-field__input"
            :aria-label="noteRequired ? t('admin.reports.noteRequired') : t('admin.reports.notePlaceholder')"
            @input="emit('update:note', ($event.target as HTMLTextAreaElement).value)"
          />
        </label>
      </div>

      <div
        v-if="canMuteAuthor"
        data-testid="admin-report-mute"
        class="rounded-xl bg-[var(--md-sys-color-surface-container)] p-3"
      >
        <label class="flex items-center gap-2 text-sm">
          <md-checkbox
            data-testid="admin-report-mute-toggle"
            :checked="muteAuthor"
            @change="emit('update:muteAuthor', !muteAuthor)"
          />
          <span>{{ t('admin.reports.muteAuthor', { name: handling?.report.targetAuthorName ?? '' }) }}</span>
        </label>
        <md-chip-set v-if="muteAuthor" class="mt-2" :aria-label="t('admin.sanctions.durationLabel')">
          <md-filter-chip
            v-for="days in MUTE_DURATION_OPTIONS"
            :key="days ?? 'forever'"
            :data-mute-days="days ?? 'forever'"
            :label="muteDurationLabel(days)"
            :selected="muteDays === days"
            @click="pickMuteDays(days, $event)"
          />
        </md-chip-set>
      </div>
      <p
        v-else-if="handling?.report.targetAuthorMuted"
        class="ui-dialog-field__hint m-0"
      >
        {{ t('admin.reports.alreadyMuted') }}
      </p>
    </div>

    <template #actions>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
        {{ t('admin.common.cancel') }}
      </button>
      <button
        type="button"
        data-testid="admin-report-confirm"
        :disabled="busy || (noteRequired && !note.trim())"
        class="ui-dialog-btn ui-dialog-btn--primary"
        @click="emit('confirm')"
      >
        {{ t('admin.common.confirm') }}
      </button>
    </template>
  </ModalDialog>
</template>
