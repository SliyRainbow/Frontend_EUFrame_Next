<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminCommentsWorkspace, { type AdminCommentScope } from '../../../components/admin/comments/AdminCommentsWorkspace.vue'
import { useSeo } from '../../../composables/ui/useSeo'

export type { AdminCommentScope }

definePageMeta({ layout: 'admin', middleware: ['backoffice'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.comments.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminCommentsWorkspace />
</template>
