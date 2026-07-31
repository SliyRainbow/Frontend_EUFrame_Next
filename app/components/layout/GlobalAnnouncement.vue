<script setup lang="ts">
import { computed } from 'vue'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
const { announcement } = useSiteSettings()
const level = computed(() => ['info', 'warning', 'critical'].includes(announcement.value.announcementLevel) ? announcement.value.announcementLevel : 'info')
const classes = computed(() => ({
  info: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200',
  warning: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200',
  critical: 'border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-200'
}[level.value]))
</script>
<template>
  <div v-if="announcement.announcementEnabled && announcement.announcementText.trim()" data-testid="global-announcement" role="status" :data-level="level" :class="['border-b px-4 py-2 text-center text-sm font-medium', classes]">
    {{ announcement.announcementText }}
  </div>
</template>
