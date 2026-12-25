<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminProductsPanel from '../../../components/admin/commerce/AdminProductsPanel.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice', 'administrator'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.products.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminProductsPanel />
</template>

<style scoped></style>
