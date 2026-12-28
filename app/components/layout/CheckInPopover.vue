<script setup lang="ts">
import { defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n, useRoute } from '#imports'

const CheckInPopoverPanel = defineAsyncComponent(() => import('./CheckInPopoverPanel.vue'))

const { t } = useI18n()
const route = useRoute()

const rootRef = ref<HTMLElement | null>(null)
const open = ref(false)
let closeTimer: ReturnType<typeof setTimeout> | undefined
let wasOpenBeforePress = false

function openCalendar() {
  if (closeTimer) clearTimeout(closeTimer)
  open.value = true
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
      <UIcon slot="icon" name="i-lucide-calendar-check" class="size-5" />
      <span class="hidden min-[360px]:inline">{{ t('topbar.checkIn') }}</span>
    </md-filled-tonal-button>

    <Transition name="ui-popover">
      <CheckInPopoverPanel
        v-if="open"
        @keep-open="openCalendar"
        @schedule-close="scheduleCloseCalendar"
        @close="closeCalendar"
      />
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
</style>
