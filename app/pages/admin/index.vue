<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminDashboardPanel from '../../components/admin/dashboard/AdminDashboardPanel.vue'
import { useSeo } from '../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.dashboard.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminDashboardPanel />
</template>

<style scoped></style>
