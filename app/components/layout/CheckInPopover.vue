<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import { useAuthNavigation } from '../../composables/auth/useAuthNavigation'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useCheckIn } from '../../composables/user/useCheckIn'
import { useFeedback } from '../../composables/ui/useFeedback'
import SignInCalendar from '../shared/SignInCalendar.vue'

const { t, tm } = useI18n()
const { isAuthenticated } = useAuthSession()
const { goToAuthPage } = useAuthNavigation()
const { calendar, pending, signIn, ensureReady } = useCheckIn()
const feedback = useFeedback()

const open = ref(false)
let closeTimer: ReturnType<typeof setTimeout> | undefined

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

function openCalendar() {
  if (closeTimer) clearTimeout(closeTimer)
  open.value = true
  if (isAuthenticated.value) void ensureReady()
}

function scheduleCloseCalendar() {
  if (closeTimer) clearTimeout(closeTimer)
  closeTimer = setTimeout(() => {
    open.value = false
  }, 160)
}

async function onAction() {
  if (buttonState.value === 'guest') {
    void goToAuthPage('login')
    open.value = false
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
  <div
    data-testid="checkin-root"
    class="relative"
    @mouseenter="openCalendar"
    @mouseleave="scheduleCloseCalendar"
    @focusin="openCalendar"
    @focusout="scheduleCloseCalendar"
  >
    <button
      data-testid="checkin-trigger"
      type="button"
      :aria-label="t('topbar.checkIn')"
      class="inline-flex h-10 items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-4 max-[359px]:px-2.5 text-[0.9375rem] font-semibold text-blue-600 hover:bg-blue-50 dark:border-blue-900 dark:bg-slate-900 dark:hover:bg-slate-800"
    >
      <UIcon name="i-lucide-calendar-check" class="size-5 shrink-0" />
      <span class="hidden min-[360px]:inline">{{ t('topbar.checkIn') }}</span>
    </button>

    <Transition name="checkin-fade">
      <section
        v-if="open"
        data-testid="checkin-calendar"
        class="absolute right-0 top-11 z-50 w-72 max-w-[calc(100vw-1rem)] overflow-hidden rounded-2xl border border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-950"
        :aria-label="t('checkIn.dailyTitle')"
        @mouseenter="openCalendar"
        @mouseleave="scheduleCloseCalendar"
      >
        <header
          data-testid="checkin-header"
          class="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800"
        >
          <span data-testid="checkin-month" class="text-sm font-semibold text-slate-700 dark:text-slate-200">
            {{ monthLabel }}
          </span>
          <span v-if="calendar" data-testid="checkin-progress" class="text-xs font-medium text-slate-400">
            {{ progressLabel }}
          </span>
        </header>

        <div class="px-4 pb-1 pt-3">
          <SignInCalendar :calendar="calendar" size="sm" />
        </div>

        <footer class="space-y-2 px-4 pb-4 pt-3">
          <p data-testid="checkin-streak" class="text-center text-xs text-slate-500 dark:text-slate-400">
            {{ streakLabel }}
          </p>
          <button
            data-testid="checkin-action"
            type="button"
            :disabled="buttonDisabled"
            :class="[
              'flex h-10 w-full items-center justify-center rounded-xl text-sm font-semibold transition',
              buttonState === 'ready'
                ? 'bg-blue-600 text-white hover:bg-blue-500'
                : buttonState === 'guest'
                  ? 'bg-blue-50 text-blue-600 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-900/40'
                  : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500',
              buttonDisabled ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
            ]"
            @click="onAction"
          >
            {{ buttonLabel }}
          </button>
        </footer>
      </section>
    </Transition>
  </div>
</template>

<style scoped>
.checkin-fade-enter-active,
.checkin-fade-leave-active {
  transition: opacity 180ms ease;
}

.checkin-fade-enter-from,
.checkin-fade-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .checkin-fade-enter-active,
  .checkin-fade-leave-active {
    transition: none;
  }
}
</style>
