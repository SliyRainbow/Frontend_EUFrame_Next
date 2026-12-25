<script setup lang="ts">
/**
 * 论坛内页面包屑导航（MDUI 2 / Material 3 色调层级规范）：
 * - 首段采用轻量化幽灵胶囊（左缘光学贴合下方主标题，悬停呈现 M3 状态层与水波纹）；
 * - 版块段采用无边框色调上下文胶囊（携带版块专属品牌色图标，点击直达对应版块筛选流），
 *   兼顾 Reddit / GitHub Discussions 的版块归属感知与桌面/移动双端舒适触控热区。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import UIcon from '../ui/UIcon.vue'

const props = withDefaults(defineProps<{
  boardSlug?: string | null
  boardName?: string | null
  boardIcon?: string | null
  boardCategoryName?: string | null
  currentLabel?: string | null
}>(), {
  boardSlug: null,
  boardName: null,
  boardIcon: null,
  boardCategoryName: null,
  currentLabel: null
})

const { t } = useI18n()

const resolvedBoardIcon = computed(() => props.boardIcon || 'i-lucide-message-square')
const boardTooltip = computed(() => {
  if (!props.boardName) return undefined
  return props.boardCategoryName ? `${props.boardCategoryName} · ${props.boardName}` : props.boardName
})
</script>

<template>
  <nav
    data-testid="forum-breadcrumb"
    class="forum-breadcrumb"
    :aria-label="t('forum.breadcrumbLabel')"
  >
    <ol class="forum-breadcrumb__list">
      <li class="forum-breadcrumb__item">
        <NuxtLink
          to="/community"
          data-testid="forum-breadcrumb-root"
          class="forum-breadcrumb__root"
        >
          <UIcon name="i-lucide-messages-square" class="size-3.5 shrink-0 opacity-80" aria-hidden="true" />
          <span>{{ t('forum.title') }}</span>
          <md-ripple />
        </NuxtLink>
      </li>

      <template v-if="boardSlug && boardName">
        <li aria-hidden="true" class="forum-breadcrumb__separator">
          <UIcon name="i-lucide-chevron-right" class="size-3.5 shrink-0" />
        </li>
        <li class="forum-breadcrumb__item min-w-0">
          <NuxtLink
            :to="{ path: '/community', query: { board: boardSlug } }"
            data-testid="forum-breadcrumb-board"
            class="forum-breadcrumb__board"
            :title="boardTooltip"
          >
            <UIcon :name="resolvedBoardIcon" class="forum-breadcrumb__board-icon size-3.5 shrink-0" aria-hidden="true" />
            <span class="truncate">{{ boardName }}</span>
            <md-ripple />
          </NuxtLink>
        </li>
      </template>

      <template v-else-if="currentLabel">
        <li aria-hidden="true" class="forum-breadcrumb__separator">
          <UIcon name="i-lucide-chevron-right" class="size-3.5 shrink-0" />
        </li>
        <li class="forum-breadcrumb__item min-w-0">
          <span
            data-testid="forum-breadcrumb-current"
            aria-current="page"
            class="forum-breadcrumb__current truncate"
          >{{ currentLabel }}</span>
        </li>
      </template>
    </ol>
  </nav>
</template>

<style scoped>
.forum-breadcrumb {
  min-width: 0;
}

.forum-breadcrumb__list {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.8125rem;
  line-height: 1.25rem;
}

.forum-breadcrumb__item {
  display: inline-flex;
  align-items: center;
}

.forum-breadcrumb__separator {
  display: inline-flex;
  align-items: center;
  color: var(--md-sys-color-outline);
}

.forum-breadcrumb__root {
  position: relative;
  display: inline-flex;
  min-height: 1.875rem;
  align-items: center;
  gap: 0.375rem;
  overflow: hidden;
  border-radius: var(--md-sys-shape-full);
  padding: 0.25rem 0.5625rem 0.25rem 0.375rem;
  color: var(--md-sys-color-on-surface-variant);
  font-weight: 500;
  white-space: nowrap;
  transition:
    background-color var(--ui-duration-fast) var(--md-motion-emphasized),
    color var(--ui-duration-fast) var(--md-motion-emphasized);
}

.forum-breadcrumb__root:hover {
  background: var(--md-sys-color-surface-container);
  color: var(--md-sys-color-on-surface);
}

.forum-breadcrumb__board {
  position: relative;
  display: inline-flex;
  min-height: 1.875rem;
  max-width: min(100%, 18rem);
  align-items: center;
  gap: 0.375rem;
  overflow: hidden;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-surface-container-low);
  padding: 0.25rem 0.75rem 0.25rem 0.625rem;
  color: var(--md-sys-color-on-surface);
  font-weight: 500;
  transition:
    background-color var(--ui-duration-fast) var(--md-motion-emphasized),
    color var(--ui-duration-fast) var(--md-motion-emphasized);
}

.forum-breadcrumb__board-icon {
  color: var(--md-sys-color-primary);
  transition: color var(--ui-duration-fast) var(--md-motion-emphasized);
}

.forum-breadcrumb__board:hover {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}

.forum-breadcrumb__board:hover .forum-breadcrumb__board-icon {
  color: var(--md-sys-color-on-secondary-container);
}

.forum-breadcrumb__current {
  display: inline-flex;
  min-height: 1.875rem;
  align-items: center;
  padding-inline: 0.375rem;
  color: var(--md-sys-color-on-surface);
  font-weight: 600;
}

.forum-breadcrumb__root:focus-visible,
.forum-breadcrumb__board:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .forum-breadcrumb__root,
  .forum-breadcrumb__board,
  .forum-breadcrumb__board-icon {
    transition: none;
  }
}
</style>
