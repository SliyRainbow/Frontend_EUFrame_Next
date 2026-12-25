<script setup lang="ts">
/**
 * 全站维护模式展示页。
 *
 * 遵循站点 Material You 纯色阶无描边规范，以馆长「溯光」举牌形象呈现温和的维护状态，
 * 不暴露后台管理入口，仅提供状态重检动作。
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { navigateTo, useI18n, useRoute } from '#imports'
import MascotMaintenanceStage from '../mascot/MascotMaintenanceStage.vue'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { resolveSafeMaintenanceReturnPath } from '../../features/system/model/sitePolicy'

const { t, locale } = useI18n()
const route = useRoute()
const siteSettings = useSiteSettings()

const mascotRef = ref<InstanceType<typeof MascotMaintenanceStage> | null>(null)
const checking = ref(false)
const bubbleText = ref<string | null>(null)
let bubbleTimer: ReturnType<typeof setTimeout> | null = null

const siteName = computed(() => siteSettings.site.value.siteName?.trim() || 'EUFrame')
const mascotName = computed(() =>
  siteSettings.site.value.mascotName?.trim() || (locale.value === 'en-US' ? 'SuGuang' : '溯光')
)
const contactEmail = computed(() => siteSettings.site.value.contactEmail?.trim() || '')
const customNotice = computed(() => siteSettings.announcement.value.maintenanceNotice?.trim() || '')
const notice = computed(() => customNotice.value || t('maintenance.defaultNotice', { name: mascotName.value }))

function showBubble(message: string) {
  bubbleText.value = message
  if (bubbleTimer) clearTimeout(bubbleTimer)
  bubbleTimer = setTimeout(() => {
    bubbleText.value = null
    bubbleTimer = null
  }, 3200)
}

function handleMascotTap() {
  showBubble(t('maintenance.mascotTap'))
}

async function checkStatus() {
  if (checking.value) return
  checking.value = true
  try {
    await siteSettings.refresh()
    if (siteSettings.announcement.value.maintenanceMode) {
      mascotRef.value?.nudge('shake')
      showBubble(t('maintenance.stillActive'))
    } else {
      await navigateTo(resolveSafeMaintenanceReturnPath(route.query.redirect), { replace: true })
    }
  } finally {
    checking.value = false
  }
}

onBeforeUnmount(() => {
  if (bubbleTimer) clearTimeout(bubbleTimer)
})
</script>

<!-- eslint-disable vue/no-deprecated-slot-attribute -- Material Web uses a native icon slot. -->
<template>
  <main
    data-testid="site-maintenance-state"
    class="maintenance-page flex min-h-dvh flex-col items-center justify-between gap-8 overflow-x-clip bg-[var(--md-sys-color-surface)] px-6 py-8 text-[var(--md-sys-color-on-surface)] sm:py-10"
  >
    <div aria-hidden="true" />

    <section class="flex w-full max-w-md flex-col items-center text-center">
      <MascotMaintenanceStage
        v-if="siteSettings.isModuleEnabled('mascot')"
        ref="mascotRef"
        :sign-title="t('maintenance.signTitle')"
        :sign-subtitle="t('maintenance.signSubtitle')"
        :label="t('maintenance.mascotLabel', { name: mascotName })"
        :bubble-text="bubbleText"
        @tap="handleMascotTap"
      />

      <h1 class="mt-2 text-xl font-bold tracking-tight text-[var(--md-sys-color-on-surface)] sm:text-2xl">
        {{ t('maintenance.title') }}
      </h1>

      <p
        data-testid="site-maintenance-notice"
        class="mt-2.5 max-w-md whitespace-pre-line break-words text-sm leading-6 text-[var(--md-sys-color-on-surface-variant)]"
      >
        {{ notice }}
      </p>

      <div class="mt-6">
        <md-filled-tonal-button
          data-testid="site-maintenance-refresh"
          :disabled="checking || undefined"
          @click="checkStatus"
        >
          <UIcon slot="icon" name="i-mdi-refresh" class="size-4" :class="checking ? 'animate-spin' : ''" />
          {{ checking ? t('maintenance.checking') : t('maintenance.retry') }}
        </md-filled-tonal-button>
      </div>
    </section>

    <footer class="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-[var(--md-sys-color-outline)]">
      <span>{{ siteName }}</span>
      <template v-if="contactEmail">
        <span aria-hidden="true">·</span>
        <a
          :href="`mailto:${contactEmail}`"
          class="text-[var(--md-sys-color-on-surface-variant)] no-underline transition-colors hover:text-[var(--md-sys-color-primary)]"
        >{{ contactEmail }}</a>
      </template>
    </footer>
  </main>
</template>

<style scoped>
.maintenance-page {
  animation: maintenance-enter var(--ui-duration-standard, 240ms) var(--md-motion-emphasized-decelerate, ease-out);
}

@keyframes maintenance-enter {
  from { opacity: 0.4; transform: translateY(0.25rem); }
  to { opacity: 1; transform: translateY(0); }
}

@media (prefers-reduced-motion: reduce) {
  .maintenance-page { animation: none; }
}
</style>
