<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n, useRoute } from '#imports'
import { useAuthNavigation } from '../../composables/auth/useAuthNavigation'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useCheckIn } from '../../composables/user/useCheckIn'
import { useFeedback } from '../../composables/ui/useFeedback'
import SignInCalendar from '../shared/SignInCalendar.vue'

const { t, tm } = useI18n()
const route = useRoute()
const { isAuthenticated } = useAuthSession()
const { goToAuthPage } = useAuthNavigation()
const { calendar, pending, signIn, ensureReady } = useCheckIn()
const feedback = useFeedback()

const rootRef = ref<HTMLElement | null>(null)
const open = ref(false)
let closeTimer: ReturnType<typeof setTimeout> | undefined
let wasOpenBeforePress = false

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

function closeCalendar() {
  if (closeTimer) clearTimeout(closeTimer)
  open.value = false
}

function scheduleCloseCalendar() {
  if (closeTimer) clearTimeout(closeTimer)
  closeTimer = setTimeout(() => {
    open.value = false
  }, 160)
}

function onTriggerPointerDown(event: PointerEvent) {
  wasOpenBeforePress = event.pointerType === 'touch' && open.value
}

function onTriggerClick() {
  if (wasOpenBeforePress) {
    wasOpenBeforePress = false
    closeCalendar()
    return
  }
  openCalendar()
}

function onDocumentPointerDown(event: PointerEvent) {
  if (open.value && !rootRef.value?.contains(event.target as Node)) {
    closeCalendar()
  }
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    closeCalendar()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown)
  document.addEventListener('keydown', onDocumentKeydown)
})

onBeforeUnmount(() => {
  if (closeTimer) clearTimeout(closeTimer)
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  document.removeEventListener('keydown', onDocumentKeydown)
})

watch(() => route.fullPath, closeCalendar)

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
  <!-- 移动端取消自身 relative，使弹层相对于整条 app-topbar 水平留边居中定位，避免从屏幕左侧裁切溢出；sm 及以上仍锚定在签到按钮右缘 -->
  <div
    ref="rootRef"
    data-testid="checkin-root"
    class="sm:relative"
    @mouseenter="openCalendar"
    @mouseleave="scheduleCloseCalendar"
    @focusin="openCalendar"
    @focusout="scheduleCloseCalendar"
  >
    <md-filled-tonal-button
      data-testid="checkin-trigger"
      type="button"
      :aria-label="t('topbar.checkIn')"
      :aria-expanded="String(open)"
      class="checkin-trigger min-w-0 shrink-0"
      @pointerdown="onTriggerPointerDown"
      @click="onTriggerClick"
    >
      <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- the Material Web custom element reads the native slot. -->
      <UIcon slot="icon" name="i-lucide-calendar-check" class="size-5" />
      <span class="hidden min-[360px]:inline">{{ t('topbar.checkIn') }}</span>
    </md-filled-tonal-button>

    <Transition name="checkin-fade">
      <section
        v-if="open"
        data-testid="checkin-calendar"
        class="checkin-panel absolute inset-x-3 top-[calc(100%+0.5rem)] z-50 mx-auto max-h-[calc(100dvh-5.5rem)] w-auto max-w-80 overflow-y-auto rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] shadow-xl sm:inset-x-auto sm:right-0 sm:top-11 sm:mx-0 sm:w-72"
        :aria-label="t('checkIn.dailyTitle')"
        @mouseenter="openCalendar"
        @mouseleave="scheduleCloseCalendar"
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
    </Transition>
  </div>
</template>

<style scoped>
@media (max-width: 639px) {
  .checkin-trigger {
    --md-filled-tonal-button-container-height: 36px;
    --md-filled-tonal-button-with-leading-icon-leading-space: 12px;
    --md-filled-tonal-button-with-leading-icon-trailing-space: 14px;
  }
}

@media (max-width: 359px) {
  .checkin-trigger {
    --md-filled-tonal-button-leading-space: 10px;
    --md-filled-tonal-button-trailing-space: 10px;
    --md-filled-tonal-button-with-leading-icon-leading-space: 10px;
    --md-filled-tonal-button-with-leading-icon-trailing-space: 10px;
  }
}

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
