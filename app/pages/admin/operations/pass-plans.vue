<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminPassPlansPanel from '../../../components/admin/operations/AdminPassPlansPanel.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice', 'administrator'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.contentPassPlans.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminPassPlansPanel />
</template>
