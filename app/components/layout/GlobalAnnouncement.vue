<script setup lang="ts">
import { computed } from 'vue'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
const { announcement } = useSiteSettings()
const level = computed(() => ['info', 'warning', 'critical'].includes(announcement.value.announcementLevel) ? announcement.value.announcementLevel : 'info')
// 背景与文字使用成对的语义颜色，随全站主题切换。
const classes = computed(() => ({
  info: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]',
  warning: 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]',
  critical: 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
}[level.value]))
</script>
<template>
  <div v-if="announcement.announcementEnabled && announcement.announcementText.trim()" data-testid="global-announcement" role="status" :data-level="level" :class="['px-4 py-2 text-center text-sm font-medium', classes]">
    {{ announcement.announcementText }}
  </div>
</template>
