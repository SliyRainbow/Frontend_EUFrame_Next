<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminGrowthPanel from '../../../components/admin/operations/AdminGrowthPanel.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice', 'administrator'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.growth.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminGrowthPanel />
</template>
