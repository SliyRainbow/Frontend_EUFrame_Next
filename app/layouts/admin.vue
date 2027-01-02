<script setup lang="ts">
/**
 * 管理后台 layout。
 *
 * Nuxt 4 推荐做法：通过 `definePageMeta({ layout: 'admin' })` 在管理端页面套用本 layout，
 * 公开端页面继续用默认 layout。AppShell 是同一份组件，只是注入差异化的 navigation
 * 与品牌名——这样侧栏折叠 / 抽屉等交互不必重写。
 *
 * 路由守卫：通过 `definePageMeta({ middleware: ['backoffice'] })` 在每个 admin 页面声明，
 * 而不是在 layout 里全局注入；这是 Nuxt 官方推荐的"页面级元数据"模式，
 * 让守卫和页面声明在同一个文件、不需要再翻 layout 才能搞清访问条件。
 */
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { useRoute } from '#imports'
import AppShell from '../components/layout/AppShell.vue'
import { navigationGroupsForAdmin, resolveAdminBreadcrumbs } from '../config/adminNavigation'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useAdminNavBadges } from '../composables/admin/useAdminNavBadges'

const route = useRoute()
const { isAdministrator } = useAuthSession()
const visibleNavigationGroups = computed(() => navigationGroupsForAdmin(isAdministrator.value))
const breadcrumbs = computed(() => resolveAdminBreadcrumbs(route.fullPath || route.path, isAdministrator.value))
const brandLabelKey = computed(() => (isAdministrator.value ? 'admin.brand' : 'admin.reviewBrand'))

// 待办角标只在管理端按权限取；公开端 layout 不碰 admin 接口。
const navBadges = useAdminNavBadges()

function refreshOnFocus() {
  void navBadges.refreshIfStale()
}

onMounted(() => {
  void navBadges.ensureLoaded()
  window.addEventListener('focus', refreshOnFocus)
})

onBeforeUnmount(() => window.removeEventListener('focus', refreshOnFocus))
</script>

<template>
  <AppShell
    data-layout-scope="admin"
    :navigation-groups="visibleNavigationGroups"
    :navigation-badges="navBadges.badges.value"
    :breadcrumbs="breadcrumbs"
    :brand-label-key="brandLabelKey"
    mode="admin"
  >
    <slot />
  </AppShell>
</template>
