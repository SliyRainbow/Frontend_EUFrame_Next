<script setup lang="ts">
/**
 * 社区论坛 · 版主申请（`/admin/forum/moderators`）：
 * 归属社区论坛域的版主权限申请审批页，批准后在同事务内授予对应版块版主权限（仅管理员可访问）。
 */
import { definePageMeta, useI18n } from '#imports'
import PageHeader from '../../../components/ui/PageHeader.vue'
import AdminForumModeratorApplications from '../../../components/admin/forum/AdminForumModeratorApplications.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice', 'administrator'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.nav.items.moderatorApplications'), robots: 'noindex,nofollow' })
</script>

<template>
  <section data-testid="admin-moderator-applications-page" class="space-y-4 pb-8">
    <PageHeader
      icon="i-lucide-user-check"
      :title="t('admin.nav.items.moderatorApplications')"
      :description="t('admin.forum.applicationsDescription')"
    />

    <AdminForumModeratorApplications />
  </section>
</template>
