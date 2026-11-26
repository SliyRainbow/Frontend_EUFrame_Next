<script setup lang="ts">
/**
 * 全站维护状态独立路由页。
 *
 * 采用 `layout: false` 脱离公共 AppShell 外壳，同时保持在标准 `<NuxtLayout><NuxtPage /></NuxtLayout>`
 * 渲染树内，避免根组件条件卸载触发 Nuxt `NUXT_E4007` 与 `NUXT_E4011` 诊断告警。
 */
import { computed } from 'vue'
import { definePageMeta, useHead, useI18n } from '#imports'
import SiteMaintenanceState from '../components/system/SiteMaintenanceState.vue'

definePageMeta({ layout: false })

const { t } = useI18n()
useHead({
  title: computed(() => t('maintenance.title'))
})
</script>

<template>
  <SiteMaintenanceState />
</template>
