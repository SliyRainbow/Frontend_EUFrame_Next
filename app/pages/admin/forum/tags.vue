<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminForumTags from '../../../components/admin/forum/AdminForumTags.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.nav.items.forumTags'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminForumTags />
</template>
