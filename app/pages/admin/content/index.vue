<script setup lang="ts">
/**
 * 作品管理页：承载全站五类投稿作品（视频/音乐/图集/文学/游戏）的全生命周期检索与状态维护，
 * 并保持 `?view=queue` 与 `?review=<id>` 深度审核工作台兼容。
 */
import { definePageMeta, useI18n } from '#imports'
import AdminContentPanel from '../../../components/admin/content/AdminContentPanel.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.content.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <section data-testid="admin-content-page" class="space-y-4">
    <AdminContentPanel />
  </section>
</template>
