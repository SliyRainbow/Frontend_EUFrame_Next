<script setup lang="ts" generic="T extends string">
import { computed } from 'vue'
import { useTablist } from '../../../composables/ui/useTablist'

const props = withDefaults(defineProps<{
  label: string
  items: { key: T; label: string; count?: number; testId: string }[]
  idPrefix?: string
}>(), {
  idPrefix: undefined
})
const activeTab = defineModel<T>({ required: true })
const activeTabIndex = computed(() => Math.max(0, props.items.findIndex(item => item.key === activeTab.value)))

const {
  tablistRef,
  tabId,
  panelId,
  tablistAttrs,
  tabAttrs,
  panelAttrs,
  onKeydown: onTablistKeydown
} = useTablist<T>({
  keys: () => props.items.map(item => item.key),
  activeKey: activeTab,
  onSelect: (key) => {
    if (key !== activeTab.value) {
      activeTab.value = key
    }
  },
  idPrefix: () => props.idPrefix
})

defineExpose({
  tabId,
  panelId,
  panelAttrs
})

function onTabChange(event: Event) {
  const index = (event.target as EventTarget & { activeTabIndex?: number }).activeTabIndex ?? -1
  const next = props.items[index]
  if (next && next.key !== activeTab.value) {
    activeTab.value = next.key
  }
}

function onTabClick(event: MouseEvent, key: T) {
  const target = event.currentTarget
  if (!(target instanceof HTMLElement && 'isTab' in target)) {
    activeTab.value = key
  }
}

function onKeydown(event: KeyboardEvent) {
  const host = event.currentTarget
  // Upgraded Material Web <md-tabs> handles its own arrow-key roving focus;
  // fall back to useTablist when unupgraded (SSR / unit tests).
  if (host instanceof HTMLElement && 'tabs' in host && Array.isArray((host as HTMLElement & { tabs?: unknown[] }).tabs)) {
    return
  }
  onTablistKeydown(event)
}
</script>

<template>
  <md-tabs
    ref="tablistRef"
    v-bind="tablistAttrs"
    auto-activate
    :aria-label="label"
    :active-tab-index="activeTabIndex"
    class="inspector-tabs"
    @change="onTabChange"
    @keydown="onKeydown"
  >
    <md-secondary-tab
      v-for="tab in items"
      :key="tab.key"
      v-bind="tabAttrs(tab.key)"
      :active="activeTab === tab.key || undefined"
      :data-testid="tab.testId"
      class="inspector-tabs__tab"
      @click="onTabClick($event, tab.key)"
    >
      <span class="inspector-tabs__label">
        <span>{{ tab.label }}</span>
        <span v-if="typeof tab.count === 'number'" aria-hidden="true" class="inspector-tabs__count">
          {{ tab.count > 999 ? '999+' : tab.count }}
        </span>
      </span>
    </md-secondary-tab>
  </md-tabs>
</template>

<style scoped>
.inspector-tabs {
  border-radius: 14px;
  overflow: hidden;
  --md-secondary-tab-container-height: 38px;
  --md-secondary-tab-container-color: var(--md-sys-color-surface-container);
  --md-secondary-tab-label-text-size: 12.5px;
  --md-secondary-tab-label-text-weight: 500;
  --md-secondary-tab-active-label-text-color: var(--md-sys-color-primary);
  --md-secondary-tab-inactive-label-text-color: var(--md-sys-color-on-surface-variant);
  --md-secondary-tab-active-indicator-color: var(--md-sys-color-primary);
}

.inspector-tabs__tab {
  min-width: 0;
  flex: 1 1 0%;
}

.inspector-tabs__label {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  white-space: nowrap;
}

.inspector-tabs__count {
  display: inline-flex;
  min-width: 18px;
  height: 17px;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  padding: 0 5px;
  font-size: 10.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface-variant);
}

.inspector-tabs__tab[aria-selected="true"] .inspector-tabs__count,
.inspector-tabs__tab[active] .inspector-tabs__count {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}
</style>
