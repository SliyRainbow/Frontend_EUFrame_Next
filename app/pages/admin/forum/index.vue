<script setup lang="ts">
/**
 * 论坛管理：帖子（审核/置顶/精华/锁定/隐藏/回收站）· 版块 CRUD · 版块分类 · 版主申请。
 * 举报已独立成跨域举报中心（/admin/reports），不再是本页的一个 tab。
 */
import { computed, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRouter } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import AdminForumTopics from '../../../components/admin/forum/AdminForumTopics.vue'
import AdminForumHighlights from '../../../components/admin/forum/AdminForumHighlights.vue'
import AdminForumBoards from '../../../components/admin/forum/AdminForumBoards.vue'
import AdminForumBoardCategories from '../../../components/admin/forum/AdminForumBoardCategories.vue'
import AdminForumModeratorApplications from '../../../components/admin/forum/AdminForumModeratorApplications.vue'
import { useSeo } from '../../../composables/ui/useSeo'
import { useAuthSession } from '../../../composables/auth/useAuthSession'

definePageMeta({ layout: 'admin', middleware: ['admin'] })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { isAdministrator } = useAuthSession()
useSeo({ title: () => t('admin.forum.title'), robots: 'noindex,nofollow' })

type ForumAdminTab = 'topics' | 'highlights' | 'boards' | 'categories' | 'applications'
const allTabs: Array<{ key: ForumAdminTab, labelKey: string, icon: string }> = [
  { key: 'topics', labelKey: 'admin.forum.tabs.topics', icon: 'i-lucide-file-text' },
  { key: 'highlights', labelKey: 'forum.highlight.heading', icon: 'i-lucide-panels-top-left' },
  { key: 'boards', labelKey: 'admin.forum.tabs.boards', icon: 'i-lucide-layout-list' },
  { key: 'categories', labelKey: 'admin.forum.tabs.categories', icon: 'i-lucide-folder-tree' },
  { key: 'applications', labelKey: 'admin.forum.tabs.applications', icon: 'i-lucide-user-check' }
]

const tabs = computed(() => allTabs.filter(tab => tab.key !== 'applications' || isAdministrator.value))

function tabFromQuery(): ForumAdminTab {
  const raw = typeof route.query.tab === 'string' ? route.query.tab : ''
  const matched = tabs.value.find(item => item.key === raw)
  return matched ? matched.key : 'topics'
}

const activeTab = ref<ForumAdminTab>(tabFromQuery())
const tabIndex = computed(() => Math.max(0, tabs.value.findIndex(tab => tab.key === activeTab.value)))
watch(isAdministrator, (allowed) => {
  if (!allowed && activeTab.value === 'applications') activeTab.value = 'topics'
}, { flush: 'sync' })

/** md-tabs 只在 change 事件的 target 上暴露新下标，没有受控 value。 */
function onTabChange(event: Event) {
  const index = (event.target as EventTarget & { activeTabIndex?: number }).activeTabIndex ?? 0
  const next = tabs.value[index]?.key ?? 'topics'
  activeTab.value = next
  void router.replace({ query: { ...route.query, tab: next === 'topics' ? undefined : next } })
}

</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div data-testid="admin-forum-page" class="space-y-4">
    <PageHeader
      icon="i-lucide-messages-square"
      :title="t('admin.forum.title')"
      :description="t('admin.forum.description')"
    />

    <!-- tabs 与其下方分隔线必须贴合，故自成一块，不参与外层 space-y -->
    <div>
      <md-tabs data-testid="admin-forum-tabs" :active-tab-index="tabIndex" @change="onTabChange">
        <md-secondary-tab
          v-for="tab in tabs"
          :key="tab.key"
          :data-testid="`admin-forum-tab-${tab.key}`"
          :active="activeTab === tab.key"
        >
          <UIcon slot="icon" :name="tab.icon" />
          {{ t(tab.labelKey) }}
        </md-secondary-tab>
      </md-tabs>
      <md-divider />
    </div>

    <AdminForumTopics v-if="activeTab === 'topics'" />
    <AdminForumBoards v-else-if="activeTab === 'boards'" />
    <AdminForumBoardCategories v-else-if="activeTab === 'categories'" />
    <AdminForumModeratorApplications v-else-if="activeTab === 'applications' && isAdministrator" />
    <KeepAlive><AdminForumHighlights v-if="activeTab === 'highlights'" /></KeepAlive>
  </div>
</template>
