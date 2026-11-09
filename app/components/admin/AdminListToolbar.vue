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
import AdminSearchField from './AdminSearchField.vue'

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
  <div class="admin-list-toolbar" :data-testid="testId">
    <md-tabs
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
      >
        {{ tab.label }}
      </md-secondary-tab>
    </md-tabs>

    <div class="admin-list-toolbar__meta">
      <AdminSearchField
        v-if="searchable"
        :model-value="searchValue"
        :placeholder="searchPlaceholder || t('admin.common.keywordPlaceholder')"
        :disabled="pending"
        :test-id="`${testId}-search`"
        @update:model-value="emit('update:searchValue', $event)"
        @search="emit('search', $event)"
      />
      <span v-if="countLabel" class="admin-list-toolbar__count">{{ countLabel }}</span>
      <md-icon-button
        type="button"
        :data-testid="`${testId}-refresh`"
        :aria-label="t('admin.common.refresh')"
        :disabled="pending"
        @click="emit('refresh')"
      >
        <UIcon name="i-lucide-refresh-cw" :class="['size-5', pending && 'animate-spin']" />
      </md-icon-button>
    </div>
  </div>
</template>

<style scoped>
.admin-list-toolbar {
  display: flex;
  min-height: 56px;
  align-items: end;
  justify-content: space-between;
  gap: 16px;
  border-bottom: 1px solid var(--md-sys-color-outline-variant);
}

/* tabs 与下方表格之间不留空隙：整块就是表格的表头延伸 */
.admin-list-toolbar__tabs {
  min-width: 0;
  flex: 1 1 auto;
  --md-secondary-tab-container-height: 56px;
  --md-secondary-tab-container-color: transparent;
}

.admin-list-toolbar__meta {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8px;
  padding-bottom: 8px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 12px;
  white-space: nowrap;
}

.admin-list-toolbar__count {
  padding-left: 4px;
}

@media (max-width: 700px) {
  .admin-list-toolbar {
    align-items: stretch;
    flex-direction: column-reverse;
    gap: 8px;
  }
  .admin-list-toolbar__meta {
    justify-content: space-between;
    padding-bottom: 0;
  }
}
</style>
