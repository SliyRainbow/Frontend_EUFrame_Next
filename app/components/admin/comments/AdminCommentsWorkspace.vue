<script setup lang="ts">
/**
 * 评论管理统一工作台容器（`/admin/comments`）：
 * 采用标准 `PageHeader` + `AdminSectionSwitch` 分段切换三大互动体裁治理：
 * - `works`（默认）：作品评论（五类作品评论目录、待审队列与删除审计）；
 * - `forum`：帖子评论（社区主楼与楼中楼跨帖巡检、精彩回复标记与删除审计）；
 * - `commerce`：商品评价（商城星级评价、买家晒图、差评筛查与违规屏蔽处置）。
 */
import { computed, defineAsyncComponent, ref, useId, watch } from 'vue'
import { useI18n, useRoute, useRouter } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import AdminSectionSwitch, { type AdminSwitchOption } from '../AdminSectionSwitch.vue'
import { createTablistIds } from '../../../composables/ui/useTablist'
import { useAdminNavBadges } from '../../../composables/admin/useAdminNavBadges'

export type AdminCommentScope = 'works' | 'forum' | 'commerce'

const AdminCommentsPanel = defineAsyncComponent(() => import('./AdminCommentsPanel.vue'))
const AdminForumRepliesPanel = defineAsyncComponent(() => import('./AdminForumRepliesPanel.vue'))
const AdminCommerceEvaluationsPanel = defineAsyncComponent(() => import('./AdminCommerceEvaluationsPanel.vue'))

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const navBadges = useAdminNavBadges()
const scopeTabsPrefix = `admin-comments-scope-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
const activePanelIds = computed(() => createTablistIds(scopeTabsPrefix, activeScope.value))

function resolveScope(query: Record<string, unknown>): AdminCommentScope {
  const raw = Array.isArray(query.scope) ? query.scope[0] : query.scope
  if (raw === 'works' || raw === 'forum' || raw === 'commerce') return raw
  if (query.productId || query.visibility || query.focus) return 'commerce'
  if (query.topicId) return 'forum'
  return 'works'
}

const activeScope = ref<AdminCommentScope>(resolveScope(route.query))

watch(
  () => [route.query.scope, route.query.productId, route.query.topicId],
  () => {
    const next = resolveScope(route.query)
    if (next !== activeScope.value) {
      activeScope.value = next
    }
  }
)

const pendingWorkComments = computed(() => navBadges.counts?.value.comments ?? 0)

const scopeOptions = computed<AdminSwitchOption[]>(() => [
  {
    key: 'works',
    icon: 'i-lucide-library-big',
    label: t('admin.comments.scopes.works'),
    badge: pendingWorkComments.value > 0 ? pendingWorkComments.value : undefined,
    testId: 'admin-comments-scope-works'
  },
  {
    key: 'forum',
    icon: 'i-lucide-messages-square',
    label: t('admin.comments.scopes.forum'),
    testId: 'admin-comments-scope-forum'
  },
  {
    key: 'commerce',
    icon: 'i-lucide-shopping-bag',
    label: t('admin.comments.scopes.commerce'),
    testId: 'admin-comments-scope-commerce'
  }
])

const activeDescription = computed(() => {
  if (activeScope.value === 'forum') return t('admin.forumReplies.description')
  if (activeScope.value === 'commerce') return t('admin.evaluations.description')
  return t('admin.comments.description')
})

function switchScope(next: string) {
  const resolved: AdminCommentScope = next === 'forum' || next === 'commerce' ? next : 'works'
  if (activeScope.value === resolved) return
  activeScope.value = resolved
  if (router?.replace) {
    void router.replace({
      query: resolved === 'works' ? {} : { scope: resolved }
    })
  }
}
</script>

<template>
  <section data-testid="admin-comments-page" class="space-y-4 pb-8">
    <PageHeader
      icon="i-lucide-message-square-text"
      :title="t('admin.comments.title')"
      :description="activeDescription"
    />

    <AdminSectionSwitch
      :options="scopeOptions"
      :model-value="activeScope"
      :aria-label="t('admin.comments.scopeLabel')"
      :id-prefix="scopeTabsPrefix"
      test-id="admin-comments-scope-tabs"
      @update:model-value="switchScope"
    />

    <div
      :id="activePanelIds.panelId"
      role="tabpanel"
      :aria-labelledby="activePanelIds.tabId"
    >
      <AdminCommentsPanel v-if="activeScope === 'works'" />
      <AdminForumRepliesPanel v-else-if="activeScope === 'forum'" />
      <AdminCommerceEvaluationsPanel v-else />
    </div>
  </section>
</template>

<style scoped>
/* 统一复用 AdminSectionSwitch，无自定义胶囊冗余样式 */
</style>
