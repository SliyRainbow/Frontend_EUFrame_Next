<script setup lang="ts">
import { computed } from 'vue'
import AppShell from '../components/layout/AppShell.vue'
import { navigationGroups } from '../config/navigation'
import { creatorNavigationGroups } from '../config/creator-navigation'
import { useContentTaxonomyNav } from '../composables/content/useContentTaxonomyNav'
import { useSiteSettings } from '../composables/system/useSiteSettings'
import { useUserTheme } from '../composables/theme/useUserTheme'
import { isCreatorPublishTypeEnabled } from '../features/system/model/site-policy'
import { arrangeNavigation } from '../features/theme/model/theme-layout'
import type { NavigationGroup } from '../types/layout'

const props = withDefaults(defineProps<{
  mode?: 'public' | 'creator'
}>(), {
  mode: 'public'
})

const isCreator = computed(() => props.mode === 'creator')
const { childrenByNavKey } = useContentTaxonomyNav()
const siteSettings = useSiteSettings()
const theme = useUserTheme()

const groups = computed<NavigationGroup[]>(() => {
  if (isCreator.value) {
    const modules = siteSettings.modules.value
    return creatorNavigationGroups.map(group => ({
      ...group,
      items: group.items
        .filter(item => item.key !== 'creator-topics' || modules.community !== false)
        .map(item => item.key === 'creator-new' && item.children
          ? {
              ...item,
              children: item.children.filter(child =>
                isCreatorPublishTypeEnabled(String(child.activeQuery?.type ?? ''), modules))
            }
          : item)
    }))
  }
  // 公共导航复用各业务目录，完成子项组合后再应用用户主题。
  const children = childrenByNavKey.value
  const withChildren = navigationGroups.map(group => ({
    ...group,
    items: group.items.map(item => children[item.key] ? { ...item, children: children[item.key] } : item)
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
