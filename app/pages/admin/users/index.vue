<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminUsersPanel from '../../../components/admin/users/AdminUsersPanel.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.users.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminUsersPanel />
</template>
