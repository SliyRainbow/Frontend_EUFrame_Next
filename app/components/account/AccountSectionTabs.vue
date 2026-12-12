<script setup lang="ts">
/**
 * 并成一项的几页之间的切换（浏览与推荐、账号设置），放在账户中心主区的顶上。
 *
 * 这是页面之间的导航，不是同一页里的面板切换，所以用链接而不是 md-tabs：能在新标签页打开，
 * 当前页用 aria-current 标出。高亮与左栏菜单同一套颜色。
 */
import { useI18n } from '#imports'
import type { AccountSubPage } from '../../config/accountNavigation'

defineProps<{
  pages: readonly AccountSubPage[]
  /** 当前页的路由段；内页算它所在的那一页 */
  active: string
  /** 这一组的名字，给读屏软件 */
  label: string
}>()

const { t } = useI18n()
</script>

<template>
  <nav
    data-testid="account-section-tabs"
    :aria-label="label"
    class="ef-account-panel mb-4 flex items-center gap-1.5 overflow-x-auto p-2"
  >
    <NuxtLink
      v-for="page in pages"
      :key="page.key"
      :to="page.to"
      :data-testid="`account-section-tab-${page.key}`"
      :aria-current="page.key === active ? 'page' : undefined"
      :class="[
        'inline-flex h-9 shrink-0 items-center rounded-full px-4 text-sm font-semibold transition',
        page.key === active
          ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300'
          : 'text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--ef-content-card-surface)] hover:text-[var(--md-sys-color-on-surface)]'
      ]"
    >
      {{ t(page.labelKey) }}
    </NuxtLink>
  </nav>
</template>
