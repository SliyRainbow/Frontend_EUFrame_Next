<script setup lang="ts">
/**
 * 管理后台 layout。
 *
 * Nuxt 4 推荐做法：通过 `definePageMeta({ layout: 'admin' })` 在管理端页面套用本 layout，
 * 公开端页面继续用默认 layout。AppShell 是同一份组件，只是注入差异化的 navigation
 * 与品牌名——这样侧栏折叠 / 抽屉等交互不必重写。
 *
 * 路由守卫：通过 `definePageMeta({ middleware: ['admin'] })` 在每个 admin 页面声明，
 * 而不是在 layout 里全局注入；这是 Nuxt 官方推荐的"页面级元数据"模式，
 * 让守卫和页面声明在同一个文件、不需要再翻 layout 才能搞清访问条件。
 */
import { computed, onBeforeUnmount, onMounted } from 'vue'
import AppShell from '../components/layout/AppShell.vue'
import { ADMIN_REPORTS_BADGE_KEY, navigationGroupsForAdmin } from '../config/admin-navigation'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useAdminReportBadge } from '../composables/admin/useAdminReportBadge'

const { isAdministrator } = useAuthSession()
const visibleNavigationGroups = computed(() => navigationGroupsForAdmin(isAdministrator.value))

// 举报待处置数只在管理端取；公开端 layout 不碰 admin 接口。
const reportBadge = useAdminReportBadge()
const navigationBadges = computed(() => ({ [ADMIN_REPORTS_BADGE_KEY]: reportBadge.openTotal.value }))

function refreshOnFocus() {
  void reportBadge.refreshIfStale()
}

onMounted(() => {
  void reportBadge.ensureLoaded()
  window.addEventListener('focus', refreshOnFocus)
})

onBeforeUnmount(() => window.removeEventListener('focus', refreshOnFocus))
</script>

<template>
  <AppShell
    data-layout-scope="admin"
    :navigation-groups="visibleNavigationGroups"
    :navigation-badges="navigationBadges"
    brand-label-key="admin.brand"
    mode="admin"
  >
    <slot />
  </AppShell>
</template>
