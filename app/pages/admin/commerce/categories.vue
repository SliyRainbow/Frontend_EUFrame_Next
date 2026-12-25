<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminCategoriesPanel from '../../../components/admin/commerce/AdminCategoriesPanel.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice', 'administrator'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.categories.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminCategoriesPanel />
</template>

<style scoped></style>
