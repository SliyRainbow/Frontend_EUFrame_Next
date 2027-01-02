<script setup lang="ts">
/**
 * 我的处罚与申诉面板：展示生效中与历史处罚记录、最新申诉进度与审核说明，并提供发起申诉入口。
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useI18n } from '#imports'
import EmptyState from '../ui/EmptyState.vue'
import LoadErrorState from '../ui/LoadErrorState.vue'
import StatusBadge, { type StatusTone } from '../ui/StatusBadge.vue'
import type { MySanctionItem } from '../../features/moderation/api/sanctions'
import { formatBusinessDateTime } from '../../utils/dateTime'
import { resolveErrorMessage } from '../../utils/errorMessage'

const SanctionAppealDialog = defineAsyncComponent(() => import('./SanctionAppealDialog.vue'))

const props = defineProps<{
  sanctions: readonly MySanctionItem[]
  loaded: boolean
  pending: boolean
  error: unknown
  submittingAppeal: boolean
  submitAppealHandler: (sanctionId: string, reason: string) => Promise<boolean>
}>()

const emit = defineEmits<{
  (e: 'retry'): void
}>()

const { t, locale } = useI18n()

const appealingSanction = ref<MySanctionItem | null>(null)
const appealDialogMounted = ref(false)
const appealError = ref<string | null>(null)

watch(appealingSanction, (v) => {
  if (v !== null) appealDialogMounted.value = true
}, { flush: 'sync' })

const appealingSummary = computed(() => {
  const target = appealingSanction.value
  if (!target) return ''
  return `${sanctionTypeLabel(target.type)} · ${target.reason}`
})

function sanctionTypeLabel(type: string): string {
  if (type === 'MUTE') return t('account.moderation.sanctions.types.MUTE')
  return t('account.moderation.sanctions.types.OTHER')
}

function sanctionState(item: MySanctionItem): { label: string, tone: StatusTone } {
  if (item.active) return { label: t('account.moderation.sanctions.state.active'), tone: 'danger' }
  if (item.revokedAt) return { label: t('account.moderation.sanctions.state.revoked'), tone: 'neutral' }
  return { label: t('account.moderation.sanctions.state.expired'), tone: 'neutral' }
}

function appealStatusMeta(status: string): { label: string, tone: StatusTone } {
  if (status === 'PENDING') return { label: t('account.moderation.appeal.status.PENDING'), tone: 'warning' }
  if (status === 'APPROVED') return { label: t('account.moderation.appeal.status.APPROVED'), tone: 'success' }
  if (status === 'REJECTED') return { label: t('account.moderation.appeal.status.REJECTED'), tone: 'danger' }
  return { label: status, tone: 'neutral' }
}

function hasPendingAppeal(item: MySanctionItem): boolean {
  return item.latestAppealStatus === 'PENDING'
}

function formatTime(iso: string | null): string {
  return formatBusinessDateTime(iso, locale.value)
}

function openAppealDialog(item: MySanctionItem) {
  if (hasPendingAppeal(item)) return
  appealError.value = null
  appealingSanction.value = item
}

function closeAppealDialog() {
  if (props.submittingAppeal) return
  appealingSanction.value = null
  appealError.value = null
}

async function handleAppealSubmit(reason: string) {
  const target = appealingSanction.value
  if (!target) return
  appealError.value = null
  try {
    const ok = await props.submitAppealHandler(target.id, reason)
    if (ok) {
      appealingSanction.value = null
    }
  } catch (err) {
    appealError.value = resolveErrorMessage(err, t, 'api.moderation.submitSanctionAppeal')
  }
}
</script>

<template>
  <div data-testid="moderation-sanctions-panel" class="space-y-4">
    <LoadErrorState
      v-if="error !== null"
      data-testid="moderation-sanctions-error"
      :compact="loaded"
      :message="resolveErrorMessage(error, t, 'account.moderation.sanctions.loadFailed')"
      :retry-label="t('account.moderation.sanctions.retry')"
      retry-test-id="moderation-sanctions-retry"
      :pending="pending"
      @retry="emit('retry')"
    />

    <div
      v-if="!loaded && error === null"
      data-testid="moderation-sanctions-skeleton"
      class="space-y-3"
      aria-hidden="true"
    >
      <div v-for="placeholder in 3" :key="placeholder" class="ef-shimmer h-28 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>

    <EmptyState
      v-else-if="loaded && sanctions.length === 0"
      plain
      icon="i-lucide-shield-check"
      data-testid="moderation-sanctions-empty"
      :message="t('account.moderation.sanctions.empty')"
    />

    <ul v-else-if="loaded" data-testid="moderation-sanctions-list" class="space-y-3">
      <li
        v-for="item in sanctions"
        :key="item.id"
        :data-testid="`moderation-sanction-item-${item.id}`"
        class="ef-account-subcard space-y-3 p-4"
      >
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-sm font-bold text-[var(--md-sys-color-on-surface)]">
              {{ sanctionTypeLabel(item.type) }}
            </span>
            <StatusBadge
              :data-testid="`moderation-sanction-state-${item.id}`"
              :tone="sanctionState(item).tone"
              :label="sanctionState(item).label"
            />
            <StatusBadge
              v-if="item.latestAppealStatus"
              :data-testid="`moderation-sanction-appeal-status-${item.id}`"
              :tone="appealStatusMeta(item.latestAppealStatus).tone"
              :label="appealStatusMeta(item.latestAppealStatus).label"
            />
          </div>

          <button
            type="button"
            :data-testid="`sanction-appeal-btn-${item.id}`"
            :disabled="hasPendingAppeal(item) || submittingAppeal"
            class="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-secondary-container)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            @click="openAppealDialog(item)"
          >
            <UIcon name="i-lucide-scale" class="size-3.5" />
            <span>{{ hasPendingAppeal(item) ? t('account.moderation.appeal.pendingAction') : t('account.moderation.appeal.action') }}</span>
          </button>
        </div>

        <div class="space-y-1 text-xs">
          <p class="text-[var(--md-sys-color-on-surface)]">
            <span class="font-semibold">{{ t('account.moderation.sanctions.reasonLabel') }}：</span>
            <span class="whitespace-pre-wrap break-words">{{ item.reason }}</span>
          </p>
          <div class="flex flex-wrap gap-x-4 gap-y-1 text-[var(--md-sys-color-on-surface-variant)]">
            <span>{{ t('account.moderation.sanctions.startsAt', { time: formatTime(item.startsAt) }) }}</span>
            <span v-if="item.expiresAt">{{ t('account.moderation.sanctions.expiresAt', { time: formatTime(item.expiresAt) }) }}</span>
            <span v-else>{{ t('account.moderation.sanctions.permanent') }}</span>
            <span v-if="item.revokedAt">{{ t('account.moderation.sanctions.revokedAt', { time: formatTime(item.revokedAt) }) }}</span>
          </div>
        </div>

        <div
          v-if="item.latestAppeal"
          :data-testid="`moderation-sanction-appeal-detail-${item.id}`"
          class="space-y-1.5 rounded-xl bg-[var(--md-sys-color-surface-container)] px-3 py-2.5 text-xs"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-semibold text-[var(--md-sys-color-on-surface)]">
              {{ t('account.moderation.appeal.latestTitle') }}
            </span>
            <span class="text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('account.moderation.appeal.submittedAt', { time: formatTime(item.latestAppeal.createdAt) }) }}
            </span>
          </div>
          <p class="whitespace-pre-wrap break-words text-[var(--md-sys-color-on-surface-variant)]">
            <span class="font-medium text-[var(--md-sys-color-on-surface)]">{{ t('account.moderation.appeal.reasonLabel') }}：</span>
            {{ item.latestAppeal.reason }}
          </p>
          <div
            v-if="item.latestAppeal.reviewNote || item.latestAppeal.reviewedAt"
            class="border-t border-slate-200/70 pt-1.5 dark:border-slate-700/70"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-medium text-[var(--md-sys-color-on-surface)]">
                {{ t('account.moderation.appeal.reviewNoteLabel') }}
              </span>
              <span v-if="item.latestAppeal.reviewedAt" class="text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('account.moderation.appeal.reviewedAt', { time: formatTime(item.latestAppeal.reviewedAt) }) }}
              </span>
            </div>
            <p v-if="item.latestAppeal.reviewNote" class="mt-0.5 whitespace-pre-wrap break-words text-[var(--md-sys-color-on-surface-variant)]">
              {{ item.latestAppeal.reviewNote }}
            </p>
          </div>
        </div>
      </li>
    </ul>

    <SanctionAppealDialog
      v-if="appealDialogMounted || appealingSanction !== null"
      :open="appealingSanction !== null"
      :submitting="submittingAppeal"
      :sanction-summary="appealingSummary"
      :error-message="appealError"
      @close="closeAppealDialog"
      @submit="handleAppealSubmit"
    />
  </div>
</template>
