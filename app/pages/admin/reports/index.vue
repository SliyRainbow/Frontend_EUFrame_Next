<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminReportsPanel from '../../../components/admin/reports/AdminReportsPanel.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.reports.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminReportsPanel />
</template>

<style scoped></style>
