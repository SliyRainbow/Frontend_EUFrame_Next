<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import DocumentationManager from '../../../../components/admin/documentation/DocumentationManager.vue'
import { useSeo } from '../../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice'] })
const { t } = useI18n()
useSeo({ title: () => t('documentation.manage'), robots: 'noindex,nofollow' })
</script>

<template>
  <DocumentationManager />
</template>
