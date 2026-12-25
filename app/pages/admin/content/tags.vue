<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminContentTags from '../../../components/admin/content/AdminContentTags.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.contentTags.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminContentTags />
</template>
