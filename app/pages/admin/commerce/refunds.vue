<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminRefundsPanel from '../../../components/admin/commerce/AdminRefundsPanel.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice', 'administrator'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.refunds.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminRefundsPanel />
</template>
