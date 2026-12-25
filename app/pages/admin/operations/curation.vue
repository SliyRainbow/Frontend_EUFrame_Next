<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminCurationPanel from '../../../components/admin/operations/AdminCurationPanel.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.heroPicks.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminCurationPanel />
</template>
