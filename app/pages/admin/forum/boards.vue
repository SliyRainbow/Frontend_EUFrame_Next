<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminForumBoards from '../../../components/admin/forum/AdminForumBoards.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.nav.items.forumBoards'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminForumBoards />
</template>
