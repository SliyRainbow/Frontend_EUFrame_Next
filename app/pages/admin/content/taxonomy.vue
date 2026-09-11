<script setup lang="ts">
import { definePageMeta } from '#imports'
import AdminContentTaxonomy from '../../../components/admin/content/AdminContentTaxonomy.vue'
import { useSeo } from '../../../composables/ui/useSeo'
import { useI18n } from 'vue-i18n'

definePageMeta({ layout: 'admin', middleware: ['admin'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.taxonomy.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminContentTaxonomy />
</template>
