<script setup lang="ts">
import { computed } from 'vue'
import AppShell from '../components/layout/AppShell.vue'
import { navigationGroups } from '../config/navigation'
import { creatorNavigationGroups } from '../config/creator-navigation'
import { useContentTaxonomyNav } from '../composables/content/useContentTaxonomyNav'
import { useUserTheme } from '../composables/theme/useUserTheme'
import { arrangeNavigation } from '../features/theme/model/theme-layout'
import type { NavigationGroup } from '../types/layout'

const props = withDefaults(defineProps<{
  mode?: 'public' | 'creator'
}>(), {
  mode: 'public'
})

const isCreator = computed(() => props.mode === 'creator')
const { childrenByNavKey } = useContentTaxonomyNav()
const theme = useUserTheme()

const groups = computed<NavigationGroup[]>(() => {
  if (isCreator.value) return creatorNavigationGroups
  // 公共侧栏：把动态子分类注入到 video/music/gallery/literature/games 五个内容项之下，
  // 再按用户主题排先后、藏入口、加快捷入口（创作者中心是工作台，不跟主题走）
  const children = childrenByNavKey.value
  const withChildren = navigationGroups.map(group => ({
    ...group,
    items: group.items.map(item => (children[item.key] ? { ...item, children: children[item.key] } : item))
  }))
  return arrangeNavigation(withChildren, theme.settings.value.sidebar)
})
const brandKey = computed(() => isCreator.value ? 'creator.brand' : 'app.name')
</script>

<template>
  <AppShell
    data-layout-scope="default"
    :navigation-groups="groups"
    :brand-label-key="brandKey"
    :mode="isCreator ? 'creator' : 'public'"
  >
    <slot />
  </AppShell>
</template>
