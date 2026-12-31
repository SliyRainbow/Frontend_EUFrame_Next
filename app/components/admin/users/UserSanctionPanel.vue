<script setup lang="ts">
import LoadErrorState from '../../ui/LoadErrorState.vue'
/**
 * 用户详情里的禁言处置：看当前是否在禁言、禁言或解除，以及历次处置记录。编辑与管理员都能用。
 *
 * 不经举报也能直接处置一个人——举报中心的「顺手禁言」只覆盖被举报的内容，
 * 连续刷屏、换着内容骚扰的人要在这里处理。禁言原因必填：对方发言时会看到它。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import {
  MUTE_DURATION_OPTIONS,
  fetchUserSanctions,
  muteUser,
  unmuteUser,
  type AdminSanctionRecord
} from '../../../features/moderation/api/sanctionAdmin'
import { textOf } from '../../../utils/controlValue'
import { formatBusinessTimestamp } from '../../../utils/dateTime'

const REASON_MAX_LENGTH = 500
const HISTORY_LIMIT = 20
const DAY_MS = 86_400_000

const props = defineProps<{
  userId: string
  /** 管理账号或自己：后端会拒绝，这里直接说明原因、不给表单 */
  blockedReason?: 'protectedAccount' | 'self' | null
}>()

const { t, locale } = useI18n()
const feedback = useFeedback()

const records = ref<AdminSanctionRecord[]>([])
const loading = ref(false)
const busy = ref(false)
const days = ref<number | null>(3)
const reason = ref('')
const failed = ref(false)
const loaded = ref(false)
const { sessionKey } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, props.userId]))
const reads = useRequestScope(identity)
const writes = useRequestScope(identity)
watch(identity, () => {
  records.value = []
  reason.value = ''
  days.value = 3
  loading.value = busy.value = loaded.value = failed.value = false
}, { flush: 'sync' })

const active = computed(() => records.value.find(record => record.active) ?? null)

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

async function load() {
  const request = reads.begin(true)
  loading.value = true
  failed.value = false
  try {
    const result = await fetchUserSanctions(props.userId, { limit: HISTORY_LIMIT, signal: request.signal })
    if (!request.current()) return
    records.value = result
    loaded.value = true
  } catch (error) {
    if (!request.current()) return
    failed.value = true
    handleError(error)
  } finally {
    if (request.current()) loading.value = false
    request.finish()
  }
}

async function run(action: (signal: AbortSignal) => Promise<unknown>, successKey: string) {
  if (busy.value || !loaded.value || failed.value || props.blockedReason) return
  const request = writes.begin()
  busy.value = true
  try {
    await action(request.signal)
    if (!request.current()) return
    reason.value = ''
    feedback.success(t(successKey))
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

function mute() {
  const text = reason.value.trim()
  if (!text) return
  void run(signal => muteUser(props.userId, { days: days.value, reason: text }, { signal }), 'admin.sanctions.muted')
}

function unmute() {
  void run(signal => unmuteUser(props.userId, { signal }), 'admin.sanctions.unmuted')
}

/** 单选 chip 点当前项会自行翻转，按权威状态回写（同举报中心） */
function pickDays(next: number | null, event: Event) {
  const chip = event.currentTarget as HTMLElement & { selected?: boolean }
  if (days.value === next) {
    chip.selected = true
    return
  }
  days.value = next
}

function durationLabel(value: number | null): string {
  return value === null ? t('admin.sanctions.duration.forever') : t('admin.sanctions.duration.days', { count: value })
}

function recordLabel(record: AdminSanctionRecord): string {
  if (!record.expiresAt) return t('admin.sanctions.record.forever')
  const length = Math.round((Date.parse(record.expiresAt) - Date.parse(record.startsAt)) / DAY_MS)
  return t('admin.sanctions.record.days', { count: Math.max(1, length) })
}

function recordState(record: AdminSanctionRecord): 'active' | 'revoked' | 'expired' {
  if (record.active) return 'active'
  return record.revokedAt ? 'revoked' : 'expired'
}

watch(() => props.userId, () => { void load() })
onMounted(() => { void load() })
</script>

<template>
  <section data-testid="admin-user-sanctions" class="space-y-4 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-6">
    <div>
      <h2 class="m-0 text-base font-bold text-[var(--md-sys-color-on-surface)]">
        {{ t('admin.sanctions.title') }}
      </h2>
      <p class="m-0 mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('admin.sanctions.description') }}
      </p>
    </div>

    <LoadErrorState v-if="failed" compact :pending="loading" :message="t('admin.common.operationFailed')" retry-test-id="admin-sanctions-retry" @retry="load" />
    <div
      v-else-if="loaded"
      data-testid="admin-user-mute-state"
      :class="[
        'flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 text-sm',
        active ? 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]' : 'bg-[var(--md-sys-color-surface-container)]'
      ]"
    >
      <div v-if="active" class="min-w-0">
        <p class="m-0 font-semibold">
          {{ active.expiresAt ? t('admin.sanctions.activeUntil', { time: formatBusinessTimestamp(active.expiresAt, { locale, preset: 'shortDateTime', emptyFallback: '', invalidFallback: 'raw' }) }) : t('admin.sanctions.activeForever') }}
        </p>
        <p v-if="active.reason" class="m-0 mt-0.5 break-words text-xs">
          {{ t('admin.sanctions.activeReason', { reason: active.reason }) }}
        </p>
      </div>
      <p v-else class="m-0 text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('admin.sanctions.notMuted') }}
      </p>
      <md-outlined-button v-if="active && !blockedReason" data-testid="admin-user-unmute" :disabled="busy || undefined" @click="unmute">
        {{ t('admin.sanctions.unmute') }}
      </md-outlined-button>
    </div>

    <p v-if="blockedReason" data-testid="admin-user-mute-blocked" class="m-0 text-sm text-[var(--md-sys-color-on-surface-variant)]">
      {{ t(`admin.sanctions.${blockedReason}`) }}
    </p>
    <form v-else-if="loaded && !failed" class="space-y-3" @submit.prevent="mute">
      <md-chip-set :aria-label="t('admin.sanctions.durationLabel')">
        <md-filter-chip
          v-for="option in MUTE_DURATION_OPTIONS" :key="option ?? 'forever'" :data-mute-days="option ?? 'forever'"
          :label="durationLabel(option)" :selected="days === option" @click="pickDays(option, $event)"
        />
      </md-chip-set>
      <md-outlined-text-field
        class="w-full" data-testid="admin-user-mute-reason" :label="t('admin.sanctions.reason')" required
        :maxlength="REASON_MAX_LENGTH" :value="reason" :supporting-text="active ? t('admin.sanctions.remuteHint') : t('admin.sanctions.reasonHint')"
        @input="reason = textOf($event)"
      />
      <div class="flex justify-end">
        <md-filled-button type="submit" data-testid="admin-user-mute" :disabled="busy || !reason.trim() || undefined">
          {{ active ? t('admin.sanctions.remute') : t('admin.sanctions.mute') }}
        </md-filled-button>
      </div>
    </form>

    <div>
      <h3 class="m-0 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ t('admin.sanctions.history') }}
      </h3>
      <p v-if="!loading && records.length === 0" class="m-0 mt-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('admin.sanctions.historyEmpty') }}
      </p>
      <ol v-else class="m-0 mt-2 list-none space-y-2 p-0">
        <li v-for="record in records" :key="record.id" :data-sanction-id="record.id" class="text-sm">
          <p class="m-0 flex flex-wrap items-center gap-2">
            <span class="font-medium">{{ recordLabel(record) }}</span>
            <span class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2 py-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`admin.sanctions.state.${recordState(record)}`) }}
            </span>
          </p>
          <p class="m-0 mt-0.5 break-words text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ record.reason || t('admin.sanctions.noReason') }}
          </p>
          <p class="m-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('admin.sanctions.recordMeta', { time: formatBusinessTimestamp(record.startsAt, { locale, preset: 'shortDateTime', emptyFallback: '', invalidFallback: 'raw' }), operator: record.issuedByName }) }}
          </p>
        </li>
      </ol>
    </div>
  </section>
</template>
