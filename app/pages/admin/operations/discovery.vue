<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminDiscoveryPanel from '../../../components/admin/operations/AdminDiscoveryPanel.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.recommendationMetrics.workspaceTitle'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminDiscoveryPanel />
</template>
