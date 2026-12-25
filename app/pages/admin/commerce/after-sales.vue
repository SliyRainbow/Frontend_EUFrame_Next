<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminAfterSalesPanel from '../../../components/admin/commerce/AdminAfterSalesPanel.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice', 'administrator'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.afterSales.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminAfterSalesPanel />
</template>
