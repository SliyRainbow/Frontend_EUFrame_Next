<script setup lang="ts">
/**
 * 管理仪表盘：3 张总览卡 + 快捷入口。
 *
 * 入口策略：
 *   - 中间件 `admin` 守卫页面访问，未登录或非管理员直接重定向，
 *     所以本页不必再做角色判断。
 *   - 数据通过 useAdminDashboard composable 拉，使用 useState 持久化，
 *     SPA 内部切换 admin 子页面回来不会重复请求。
 */
import { onMounted } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import PageHeader from '../../components/content/common/PageHeader.vue'
import StatCard from '../../components/admin/StatCard.vue'
import { useAdminDashboard } from '../../composables/admin/useAdminDashboard'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSeo } from '../../composables/ui/useSeo'
import { ApiError } from '../../services/http'

definePageMeta({
  layout: 'admin',
  middleware: ['admin']
})

const { t } = useI18n()
const { stats, pending, load } = useAdminDashboard()
const feedback = useFeedback()

useSeo({
  title: () => t('admin.dashboard.title'),
  robots: 'noindex,nofollow'
})

async function reload() {
  try {
    await load()
  } catch (err) {
    // 页面顶部 retry 按钮已经引导用户，再加一条 toast 就重复了——交给全局 http hook
    if (err instanceof ApiError) err.silent = true
    feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
  }
}

onMounted(() => {
  if (!stats.value) reload()
})
</script>

<template>
  <section data-testid="admin-dashboard" class="space-y-5">
    <PageHeader
      icon="i-lucide-layout-dashboard"
      :title="t('admin.dashboard.title')"
      :description="t('admin.dashboard.subtitle')"
    >
      <template #actions>
        <button
          type="button"
          class="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          :disabled="pending"
          @click="reload"
        >
          <UIcon
            name="i-lucide-refresh-cw"
            :class="['size-3.5', pending ? 'animate-spin' : '']"
          />
          {{ t('admin.common.refresh') }}
        </button>
      </template>
    </PageHeader>

    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <StatCard
        icon="i-lucide-users"
        tone="blue"
        :label="t('admin.dashboard.stats.totalUsers')"
        :value="stats?.totalUsers ?? '—'"
      />
      <StatCard
        icon="i-lucide-layers"
        tone="emerald"
        :label="t('admin.dashboard.stats.totalContents')"
        :value="stats?.totalContents ?? '—'"
      />
      <StatCard
        icon="i-lucide-clock"
        tone="amber"
        :label="t('admin.dashboard.stats.pendingReviews')"
        :value="stats?.pendingReviews ?? '—'"
      />
    </div>
  </section>
</template>
