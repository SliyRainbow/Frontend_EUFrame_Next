<script setup lang="ts">
/**
 * 管理端列表工具条：左侧状态 tabs，右侧搜索 + 计数 + 刷新，底边一条线与表格贴合。
 *
 * 抽出来的原因：内容审核与论坛管理原先各写一套筛选栏（一边 md-tabs + 计数、
 * 一边搜索表单 + chip 组 + 独立"搜索"按钮），同一个后台里看着像两个产品。
 * 后续列表页一律复用这里，改一次全站一致。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import SearchField from '../ui/SearchField.vue'

export interface AdminToolbarTab {
  key: string
  label: string
}

const props = withDefaults(defineProps<{
  tabs: AdminToolbarTab[]
  activeKey: string
  /** tabs 的无障碍名称（"稿件状态筛选"） */
  tabsLabel: string
  /** 右侧计数文案，已 i18n（"共 128 篇"）；不传则不显示 */
  countLabel?: string
  pending?: boolean
  /** 是否显示搜索框；不显示时右侧只有计数与刷新 */
  searchable?: boolean
  searchValue?: string
  searchPlaceholder?: string
  testId?: string
}>(), {
  countLabel: '',
  pending: false,
  searchable: false,
  searchValue: '',
  searchPlaceholder: '',
  testId: 'admin-list-toolbar'
})

const emit = defineEmits<{
  'update:activeKey': [key: string]
  'update:searchValue': [value: string]
  search: [value: string]
  refresh: []
}>()

const { t } = useI18n()

const activeIndex = computed(() => Math.max(0, props.tabs.findIndex(tab => tab.key === props.activeKey)))

/** md-tabs 只在 change 事件的 target 上暴露新下标，没有受控 value。 */
function onTabChange(event: Event) {
  const index = (event.target as EventTarget & { activeTabIndex?: number }).activeTabIndex ?? 0
  const next = props.tabs[index]?.key
  if (next !== undefined && next !== props.activeKey) emit('update:activeKey', next)
}
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div :class="['admin-list-toolbar', tabs.length <= 1 && 'admin-list-toolbar--compact']" :data-testid="testId">
    <md-tabs
      v-if="tabs.length > 1"
      class="admin-list-toolbar__tabs"
      :active-tab-index="activeIndex"
      :aria-label="tabsLabel"
      @change="onTabChange"
    >
      <md-secondary-tab
        v-for="tab in tabs"
        :key="tab.key"
        :data-testid="`${testId}-tab-${tab.key}`"
        :active="tab.key === activeKey"
        @click="tab.key !== activeKey && emit('update:activeKey', tab.key)"
      >
        {{ tab.label }}
      </md-secondary-tab>
    </md-tabs>
    <div v-else class="flex min-w-0 flex-1 items-center px-1 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
      {{ tabs[0]?.label || tabsLabel }}
    </div>

    <div class="admin-list-toolbar__meta">
      <slot name="extra" />
      <SearchField
        v-if="searchable"
        class="admin-list-toolbar__search"
        :model-value="searchValue"
        :placeholder="searchPlaceholder || t('admin.common.keywordPlaceholder')"
        :disabled="pending"
        :test-id="`${testId}-search`"
        @update:model-value="emit('update:searchValue', $event)"
        @search="emit('search', $event)"
      />
      <span v-if="countLabel" class="admin-list-toolbar__count">{{ countLabel }}</span>
    </div>
  </div>
</template>

<style scoped>
.admin-list-toolbar {
  display: flex;
  min-height: 56px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 18px;
  border-radius: var(--md-sys-shape-large);
  background: var(--md-sys-color-surface-container-low);
}

.admin-list-toolbar__tabs {
  min-width: 0;
  flex: 0 1 auto;
  align-self: stretch;
  --md-secondary-tab-container-height: 56px;
  --md-secondary-tab-container-color: transparent;
  --md-secondary-tab-active-indicator-height: 3px;
  --md-secondary-tab-active-indicator-shape: 3px 3px 0 0;
}

.admin-list-toolbar__tabs::part(divider) {
  display: none;
}

.admin-list-toolbar__tabs md-secondary-tab {
  flex: 0 0 auto;
  padding-inline: 20px;
}

.admin-list-toolbar__meta {
  display: flex;
  min-width: 0;
  flex: 0 1 auto;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  padding-block: 8px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 12px;
  white-space: nowrap;
}

.admin-list-toolbar__search {
  width: clamp(13rem, 20vw, 18rem);
}

.admin-list-toolbar__count {
  display: inline-flex;
  height: 32px;
  flex-shrink: 0;
  align-items: center;
  padding: 0 12px;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 12px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 760px) {
  .admin-list-toolbar {
    align-items: stretch;
    flex-direction: column-reverse;
    gap: 4px;
    padding: 10px 12px 0;
  }

  .admin-list-toolbar--compact {
    padding: 8px 12px;
  }

  .admin-list-toolbar__tabs {
    width: 100%;
  }

  .admin-list-toolbar__tabs md-secondary-tab {
    flex: 1 0 auto;
    padding-inline: 14px;
  }

  .admin-list-toolbar__meta {
    justify-content: space-between;
    padding-block: 0;
  }

  .admin-list-toolbar__search {
    width: 100%;
    flex: 1 1 auto;
  }
}
</style>
