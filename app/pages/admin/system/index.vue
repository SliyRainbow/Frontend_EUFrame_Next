<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminSystemOverviewPanel from '../../../components/admin/system/AdminSystemOverviewPanel.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({
  layout: 'admin',
  middleware: ['backoffice', 'administrator']
})

const { t } = useI18n()
useSeo({ title: () => t('admin.system.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminSystemOverviewPanel />
</template>
