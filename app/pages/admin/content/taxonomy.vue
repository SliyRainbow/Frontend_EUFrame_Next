<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminContentTaxonomy from '../../../components/admin/content/AdminContentTaxonomy.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.taxonomy.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <div data-testid="admin-taxonomy-page">
    <AdminContentTaxonomy />
  </div>
</template>
