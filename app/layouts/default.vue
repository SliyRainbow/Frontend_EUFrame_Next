<script setup lang="ts">
import { computed } from 'vue'
import AppShell from '../components/layout/AppShell.vue'
import { navigationGroups } from '../config/navigation'
import { creatorNavigationGroups } from '../config/creator-navigation'
import { useContentTaxonomyNav } from '../composables/content/useContentTaxonomyNav'
import type { NavigationGroup } from '../types/layout'

const props = withDefaults(defineProps<{
  mode?: 'public' | 'creator'
}>(), {
  mode: 'public'
})

const isCreator = computed(() => props.mode === 'creator')
const { childrenByNavKey } = useContentTaxonomyNav()

const groups = computed<NavigationGroup[]>(() => {
  if (isCreator.value) return creatorNavigationGroups
  // 公共侧栏：把动态子分类注入到 video/music/gallery/literature/games 五个内容项之下。
  const children = childrenByNavKey.value
  return navigationGroups.map(group => ({
    ...group,
    items: group.items.map(item => (children[item.key] ? { ...item, children: children[item.key] } : item))
  }))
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
