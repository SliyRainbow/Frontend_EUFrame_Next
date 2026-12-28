<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useI18n } from '#imports'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useCheckIn } from '../../composables/user/useCheckIn'
import { useFeedback } from '../../composables/ui/useFeedback'
import SignInCalendar from '../account/SignInCalendar.vue'

const emit = defineEmits<{
  keepOpen: []
  scheduleClose: []
  close: []
}>()

const { t, tm } = useI18n()
const { isAuthenticated } = useAuthSession()
const { openAuthDialog } = useAuthDialog()
const { calendar, pending, signIn, ensureReady } = useCheckIn()
const feedback = useFeedback()

const monthNames = computed(() => tm('checkIn.monthNames') as string[])

const monthLabel = computed(() => {
  const data = calendar.value
  if (!data) return t('checkIn.dailyTitle')
  const monthName = monthNames.value[data.month - 1] ?? String(data.month)
  return t('checkIn.monthFormat', { month: monthName })
})

const progressLabel = computed(() => {
  const data = calendar.value
  if (!data) return ''
  return t('checkIn.monthlyProgress', {
    signed: data.signedDays.length,
    total: data.daysInMonth
  })
})

const streakLabel = computed(() => {
  const days = calendar.value?.continueDays ?? 0
  return t('checkIn.streakDays', { days })
})

type ButtonState = 'guest' | 'signed' | 'ready' | 'loading'

const buttonState = computed<ButtonState>(() => {
  if (!isAuthenticated.value) return 'guest'
  if (!calendar.value) return 'loading'
  if (calendar.value.signedToday) return 'signed'
  return 'ready'
})

const buttonLabel = computed(() => {
  switch (buttonState.value) {
    case 'guest':
      return t('checkIn.signInButtonGuest')
    case 'signed':
      return t('checkIn.signInButtonDisabled')
    case 'loading':
      return t('checkIn.signInButton')
    case 'ready': {
      const data = calendar.value
      if (!data) return t('checkIn.signInButton')
      return t('checkIn.signInButtonReward', {
        points: data.nextRewardPoints,
        exp: data.nextRewardExp
      })
    }
    default:
      return t('checkIn.signInButton')
  }
})

const buttonDisabled = computed(() => {
  return buttonState.value === 'signed' || buttonState.value === 'loading' || pending.value
})

onMounted(() => {
  if (isAuthenticated.value) void ensureReady()
})

async function onAction() {
  if (buttonState.value === 'guest') {
    void openAuthDialog('login')
    emit('close')
    return
  }
  if (buttonState.value !== 'ready') return
  try {
    const result = await signIn()
    feedback.success({
      title: t('feedback.actions.checkInSuccess', { exp: result.rewardExp, points: result.rewardPoints })
    })
  } catch {
    // 错误已写入 useCheckIn().error，全局 http hook 也会 toast——这里不重复处理
  }
}
</script>

<template>
  <section
    data-testid="checkin-calendar"
    data-origin="top-end"
    class="checkin-panel absolute inset-x-3 top-[calc(100%+0.5rem)] z-50 mx-auto max-h-[calc(100dvh-5.5rem)] w-auto max-w-80 overflow-y-auto rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] shadow-xl sm:inset-x-auto sm:right-0 sm:top-11 sm:mx-0 sm:w-72"
    :aria-label="t('checkIn.dailyTitle')"
    @mouseenter="emit('keepOpen')"
    @mouseleave="emit('scheduleClose')"
  >
    <header
      data-testid="checkin-header"
      class="flex items-center justify-between border-b border-[var(--md-sys-color-outline-variant)] px-4 py-3 max-[359px]:px-3"
    >
      <span data-testid="checkin-month" class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ monthLabel }}
      </span>
      <span v-if="calendar" data-testid="checkin-progress" class="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
        {{ progressLabel }}
      </span>
    </header>

    <div class="px-4 pb-1 pt-3 max-[359px]:px-3">
      <SignInCalendar :calendar="calendar" size="sm" />
    </div>

    <footer class="space-y-2 px-4 pb-4 pt-3 max-[359px]:px-3">
      <p data-testid="checkin-streak" class="text-center text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ streakLabel }}
      </p>
      <!-- 已可签到 → 主操作（filled）；未登录/加载中/已签到 → 次级与禁用态（tonal） -->
      <md-filled-button
        v-if="buttonState === 'ready'"
        data-testid="checkin-action"
        type="button"
        class="w-full"
        :disabled="buttonDisabled"
        @click="onAction"
      >
        {{ buttonLabel }}
      </md-filled-button>
      <md-filled-tonal-button
        v-else
        data-testid="checkin-action"
        type="button"
        class="w-full"
        :disabled="buttonDisabled"
        @click="onAction"
      >
        {{ buttonLabel }}
      </md-filled-tonal-button>
    </footer>
  </section>
</template>
