<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminDecorationsPanel from '../../../components/admin/operations/AdminDecorationsPanel.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice', 'administrator'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.decorations.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminDecorationsPanel />
</template>
