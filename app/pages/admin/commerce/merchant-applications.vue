<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminMerchantApplicationsPanel from '../../../components/admin/commerce/AdminMerchantApplicationsPanel.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice', 'administrator'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.merchantApplications.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminMerchantApplicationsPanel />
</template>
