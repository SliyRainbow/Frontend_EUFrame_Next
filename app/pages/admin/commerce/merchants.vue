<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminMerchantsPanel from '../../../components/admin/commerce/AdminMerchantsPanel.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice', 'administrator'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.merchants.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminMerchantsPanel />
</template>

<style scoped></style>
