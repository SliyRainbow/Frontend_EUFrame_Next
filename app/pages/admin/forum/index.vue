<script setup lang="ts">
/**
 * 社区论坛 · 帖子管理（`/admin/forum`）：
 * 专注承载社区主题帖的待审队列与全生命周期状态管理（置顶、加精、锁定、下架退回、恢复、回收站及 `?review=<id>` 深链）。
 */
import { computed } from 'vue'
import { definePageMeta, useI18n, useRoute } from '#imports'
import AdminForumTopics, { type ForumTopicViewKey } from '../../../components/admin/forum/AdminForumTopics.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice'] })

const { t } = useI18n()
const route = useRoute()
useSeo({ title: () => t('admin.forum.title'), robots: 'noindex,nofollow' })

const VALID_VIEWS: readonly ForumTopicViewKey[] = [
  'PENDING',
  'all',
  'PUBLISHED',
  'REJECTED',
  'DELETED'
]

const initialView = computed<ForumTopicViewKey>(() => {
  const rawStatus = typeof route.query.status === 'string' ? route.query.status : ''
  const rawView = typeof route.query.view === 'string' ? route.query.view : ''
  const candidate = rawView || rawStatus
  if ((VALID_VIEWS as readonly string[]).includes(candidate)) {
    return candidate as ForumTopicViewKey
  }
  return 'PENDING'
})
</script>

<template>
  <section data-testid="admin-forum-page" class="space-y-4">
    <AdminForumTopics :default-view="initialView" />
  </section>
</template>
