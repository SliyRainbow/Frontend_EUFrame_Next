<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminDocumentCategories from '../../../components/admin/documentation/AdminDocumentCategories.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.nav.items.documentCategories'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminDocumentCategories />
</template>
