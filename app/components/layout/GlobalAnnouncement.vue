<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useRequestHeaders, useState } from '#imports'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useSiteSettings } from '../../composables/system/useSiteSettings'

const DISMISSED_COOKIE_KEY = 'euframe_announcement_dismissed'
const DISMISSED_COOKIE_MAX_AGE = 60 * 60 * 24 * 30
const DIGEST_PATTERN = /^[0-9a-f]{8}$/

function computeAnnouncementDigest(level: string, text: string): string {
  const normalized = text.trim()
  if (!normalized) return ''
  const input = `${level}:${normalized}`
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function readDismissedDigest(cookieHeader: string | null | undefined): string {
  if (!cookieHeader) return ''
  for (const segment of cookieHeader.split(';')) {
    const separator = segment.indexOf('=')
    if (separator < 0) continue
    if (segment.slice(0, separator).trim() !== DISMISSED_COOKIE_KEY) continue
    const value = decodeURIComponent(segment.slice(separator + 1).trim()).toLowerCase()
    return DIGEST_PATTERN.test(value) ? value : ''
  }
  return ''
}

const { t } = useI18n()
const { announcement } = useSiteSettings()
const { isAdministrator } = useAuthSession()
const showMaintenanceBanner = computed(() =>
  announcement.value.maintenanceMode && isAdministrator.value)
const requestCookies = import.meta.server ? useRequestHeaders(['cookie']).cookie : undefined
const dismissedDigest = useState<string>('announcement-dismissed-digest', () =>
  readDismissedDigest(import.meta.server ? requestCookies : (typeof document !== 'undefined' ? document.cookie : '')))

const level = computed(() =>
  ['info', 'warning', 'critical'].includes(announcement.value.announcementLevel)
    ? announcement.value.announcementLevel
    : 'info')

const currentDigest = computed(() =>
  announcement.value.announcementEnabled
    ? computeAnnouncementDigest(level.value, announcement.value.announcementText)
    : '')

const visible = computed(() =>
  Boolean(currentDigest.value) && dismissedDigest.value !== currentDigest.value)

// 背景与文字使用成对的语义颜色，随全站主题切换。
const classes = computed(() => ({
  info: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]',
  warning: 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]',
  critical: 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
}[level.value]))

function dismiss() {
  const digest = currentDigest.value
  if (!digest) return
  dismissedDigest.value = digest
  if (typeof document !== 'undefined') {
    const secure = typeof location !== 'undefined' && location.protocol === 'https:' ? '; Secure' : ''
    document.cookie = `${DISMISSED_COOKIE_KEY}=${digest}; Path=/; Max-Age=${DISMISSED_COOKIE_MAX_AGE}; SameSite=Lax${secure}`
  }
}
</script>

<template>
  <div
    v-if="showMaintenanceBanner"
    data-testid="maintenance-active-banner"
    role="status"
    class="flex flex-wrap items-center justify-center gap-2 bg-[var(--md-custom-color-warning-container)] px-4 py-1.5 text-center text-xs font-semibold leading-4 text-[var(--md-custom-color-on-warning-container)]"
  >
    <UIcon name="i-lucide-wrench" class="size-3.5 shrink-0" />
    <span>{{ t('maintenance.adminBanner') }}</span>
    <NuxtLink
      to="/admin/system/maintenance"
      class="underline underline-offset-2 hover:opacity-80"
    >
      {{ t('maintenance.manageLink') }}
    </NuxtLink>
  </div>
  <div
    v-if="visible"
    data-testid="global-announcement"
    role="status"
    :data-level="level"
    :class="['relative flex items-center justify-center px-10 py-2 text-center text-sm font-medium leading-5', classes]"
  >
    <span class="min-w-0 break-words">{{ announcement.announcementText }}</span>
    <button
      type="button"
      data-testid="global-announcement-close"
      :aria-label="t('topbar.closeAnnouncement')"
      :title="t('topbar.closeAnnouncement')"
      class="announcement-close absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center overflow-hidden rounded-full opacity-75 transition hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-current"
      @click="dismiss"
    >
      <md-ripple />
      <UIcon name="i-lucide-x" class="size-4 shrink-0" />
    </button>
  </div>
</template>

<style scoped>
.announcement-close {
  --md-ripple-hover-color: currentColor;
  --md-ripple-pressed-color: currentColor;
}

.announcement-close:hover {
  background-color: color-mix(in srgb, currentColor 10%, transparent);
}
</style>
