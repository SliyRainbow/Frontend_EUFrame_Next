<script setup lang="ts">
/**
 * 管理端统一列表工具条：承载同心圆角胶囊状态分段栏（含内联待办计数角标与滑块指示器）、右侧扩展槽与检索框，以及可选的次级维度筛选栏。
 *
 * 对齐主流商业后台与 MDUI 2 / Material Design 3 规范：
 * - 采用静态首屏内联的 `md-text-button` 胶囊与测量式色调滑块（`secondary-container`），消除直角矩形悬停层与外层圆角卡片顶角的碰撞，
 *   并在 SSR 首帧与客户端水合间保持零布局跳变；
 * - 状态/分类维度计数统一归属在对应标签内联角标，分页总条数统一归属在表格底部分页栏，不在右上角悬空重复展示计数胶囊；
 * - 当既无多页签、又无检索框与扩展筛选槽时自动收起，避免在纯静态规则表上方产生空置工具栏条。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import SearchField from '../ui/SearchField.vue'
import { useTablist } from '../../composables/ui/useTablist'

export interface AdminToolbarTab {
  key: string
  label: string
  /** 可选内联计数角标；大于 0 时紧跟在页签名右侧渲染紧凑数字胶囊 */
  badge?: number
}

const props = withDefaults(defineProps<{
  tabs?: AdminToolbarTab[]
  activeKey?: string
  /** 状态分段栏的无障碍名称 */
  tabsLabel?: string
  /** 可选自定义 ID 前缀，用于外部将表格区域以 `role="tabpanel"` 关联到当前页签 */
  idPrefix?: string
  /** 可选外部受控面板 ID；传入后激活页签将输出 `aria-controls` 指向该面板 */
  panelId?: string
  pending?: boolean
  /** 是否展示关键字搜索框 */
  searchable?: boolean
  searchValue?: string
  searchPlaceholder?: string
  testId?: string
}>(), {
  tabs: () => [],
  activeKey: 'all',
  tabsLabel: '',
  idPrefix: undefined,
  panelId: undefined,
  pending: false,
  searchable: false,
  searchValue: '',
  searchPlaceholder: '',
  testId: 'admin-list-toolbar'
})

const emit = defineEmits<{
  'update:activeKey': [key: string]
  'update:searchValue': [value: string]
  'search': [value: string]
}>()

const { t } = useI18n()

const tabsHost = ref<HTMLElement | null>(null)
const singleHeading = computed(() => props.tabs[0]?.label || props.tabsLabel)
const resolvedTabsLabel = computed(() => props.tabsLabel?.trim() || t('admin.common.statusFilterTabs'))

const glider = ref({ ready: false, left: 0, top: 0, width: 0, height: 0 })
const gliderAnimated = ref(false)
let resizeObserver: ResizeObserver | null = null
let resizeSyncFrame: number | null = null

function cancelScheduledResizeSync() {
  if (resizeSyncFrame !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(resizeSyncFrame)
  }
  resizeSyncFrame = null
}

function scheduleResizeGeometrySync() {
  if (typeof requestAnimationFrame !== 'function') {
    syncActiveTabGeometry(false, false)
    return
  }
  if (resizeSyncFrame !== null) return
  resizeSyncFrame = requestAnimationFrame(() => {
    resizeSyncFrame = null
    syncActiveTabGeometry(false, false)
  })
}

const gliderStyle = computed(() => {
  if (!glider.value.ready) return undefined
  return {
    width: `${glider.value.width}px`,
    height: `${glider.value.height}px`,
    transform: `translate3d(${glider.value.left}px, ${glider.value.top}px, 0)`
  }
})

function syncActiveTabGeometry(animate: boolean, scrollIntoView = false) {
  cancelScheduledResizeSync()
  const host = tabsHost.value
  if (!host || props.tabs.length <= 1) {
    glider.value = { ready: false, left: 0, top: 0, width: 0, height: 0 }
    gliderAnimated.value = false
    return
  }
  const tabEl = host.querySelector<HTMLElement>(`[data-testid="${props.testId}-tab-${props.activeKey}"]`)
  if (!tabEl) return

  const width = tabEl.offsetWidth
  const height = tabEl.offsetHeight
  if (width > 0 && height > 0) {
    gliderAnimated.value = animate && glider.value.ready
    glider.value = {
      ready: true,
      left: tabEl.offsetLeft,
      top: tabEl.offsetTop,
      width,
      height
    }
  }

  if (scrollIntoView && host.scrollWidth > host.clientWidth) {
    const targetLeft = tabEl.offsetLeft - (host.clientWidth - width) / 2
    host.scrollLeft = Math.max(0, targetLeft)
  }
}

function observeTabsResize() {
  cancelScheduledResizeSync()
  resizeObserver?.disconnect()
  resizeObserver = null
  const host = tabsHost.value
  if (!host || typeof ResizeObserver === 'undefined') return
  resizeObserver = new ResizeObserver(() => {
    scheduleResizeGeometrySync()
  })
  resizeObserver.observe(host)
  for (const child of host.querySelectorAll<HTMLElement>('.admin-list-toolbar__tab')) {
    resizeObserver.observe(child)
  }
}

function selectTab(key: string) {
  if (key !== props.activeKey) {
    emit('update:activeKey', key)
  }
}

const {
  tabId,
  panelId: resolvePanelId,
  tablistAttrs,
  tabAttrs,
  panelAttrs,
  onKeydown: onTabsKeydown
} = useTablist<string>({
  keys: () => props.tabs.map(tab => tab.key),
  activeKey: () => props.activeKey,
  onSelect: selectTab,
  idPrefix: () => props.idPrefix,
  tablistRef: tabsHost,
  panelIdFor: props.panelId ? () => props.panelId : undefined,
  isPanelMounted: key => Boolean(props.panelId) && key === props.activeKey
})

const activeTabId = computed(() => tabId(props.activeKey))

defineExpose({
  tabId,
  panelId: resolvePanelId,
  activeTabId,
  panelAttrs
})

watch(() => props.activeKey, () => {
  void nextTick(() => syncActiveTabGeometry(true, true))
})

watch(() => props.tabs.map(tab => tab.key).join('\0'), () => {
  void nextTick(() => {
    observeTabsResize()
    syncActiveTabGeometry(false, false)
  })
})

onMounted(() => {
  void nextTick(() => {
    observeTabsResize()
    syncActiveTabGeometry(false, true)
  })
})

onBeforeUnmount(() => {
  cancelScheduledResizeSync()
  resizeObserver?.disconnect()
  resizeObserver = null
})
</script>

<template>
  <div
    v-if="tabs.length > 1 || Boolean($slots.extra) || searchable || Boolean($slots.filters)"
    :class="[
      'admin-list-toolbar',
      tabs.length <= 1 && 'admin-list-toolbar--compact',
      searchable && 'admin-list-toolbar--searchable'
    ]"
    :data-testid="testId"
  >
    <div v-if="tabs.length > 1 || Boolean($slots.extra) || searchable" class="admin-list-toolbar__bar">
      <div
        v-if="tabs.length > 1"
        ref="tabsHost"
        v-bind="tablistAttrs"
        class="admin-list-toolbar__tabs"
        :aria-label="resolvedTabsLabel"
        :data-glider-ready="glider.ready ? 'true' : 'false'"
        @keydown="onTabsKeydown"
      >
        <span
          class="admin-list-toolbar__glider"
          :class="{ 'admin-list-toolbar__glider--animated': gliderAnimated }"
          :style="gliderStyle"
          aria-hidden="true"
        />
        <md-text-button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          v-bind="tabAttrs(tab.key)"
          :active="tab.key === activeKey ? 'true' : undefined"
          :class="[
            'admin-list-toolbar__tab',
            tab.key === activeKey && 'admin-list-toolbar__tab--active'
          ]"
          :data-testid="`${testId}-tab-${tab.key}`"
          @click="selectTab(tab.key)"
        >
          <span class="admin-list-toolbar__tab-content">
            <span>{{ tab.label }}</span>
            <span
              v-if="typeof tab.badge === 'number' && tab.badge > 0"
              :class="[
                'admin-list-toolbar__badge',
                tab.key === activeKey && 'admin-list-toolbar__badge--active'
              ]"
            >{{ tab.badge > 99 ? '99+' : tab.badge }}</span>
          </span>
        </md-text-button>
      </div>
      <div
        v-else-if="singleHeading"
        class="admin-list-toolbar__heading flex min-w-0 flex-1 items-center px-1.5 text-sm font-semibold text-[var(--md-sys-color-on-surface)]"
      >
        {{ singleHeading }}
      </div>

      <div v-if="Boolean($slots.extra) || searchable" class="admin-list-toolbar__meta">
        <div v-if="$slots.extra" class="admin-list-toolbar__extra">
          <slot name="extra" />
        </div>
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
      </div>
    </div>

    <div v-if="$slots.filters" class="admin-list-toolbar__filters">
      <slot name="filters" />
    </div>
  </div>
</template>

<style scoped>
.admin-list-toolbar {
  display: flex;
  flex-direction: column;
  border: none;
  border-bottom: 1px solid rgba(121, 116, 126, 0.14);
  border-radius: var(--admin-docked-radius, var(--admin-card-radius, 1.125rem));
  background: var(--md-sys-color-surface-container);
}

.admin-list-toolbar__bar {
  display: flex;
  min-height: 52px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 16px 6px 10px;
}

.admin-list-toolbar__tabs {
  position: relative;
  isolation: isolate;
  display: flex;
  min-width: 0;
  max-width: 100%;
  flex: 0 1 auto;
  align-items: center;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: none;
}

.admin-list-toolbar__tabs::-webkit-scrollbar {
  display: none;
}

.admin-list-toolbar__glider {
  position: absolute;
  z-index: 0;
  top: 0;
  left: 0;
  border-radius: 9999px;
  background-color: var(--md-sys-color-secondary-container);
  pointer-events: none;
}

.admin-list-toolbar__glider--animated {
  transition:
    transform var(--ui-duration-standard, 240ms) var(--md-motion-emphasized),
    width var(--ui-duration-standard, 240ms) var(--md-motion-emphasized);
}

.admin-list-toolbar__tabs[data-glider-ready="false"] .admin-list-toolbar__glider {
  opacity: 0;
}

.admin-list-toolbar__tabs[data-glider-ready="false"] .admin-list-toolbar__tab--active {
  background-color: var(--md-sys-color-secondary-container);
}

.admin-list-toolbar__tab {
  position: relative;
  z-index: 1;
  flex: 0 0 auto;
  min-width: 0;
  border-radius: 9999px;
  --md-text-button-container-height: 36px;
  --md-text-button-container-shape: 9999px;
  --md-text-button-leading-space: 15px;
  --md-text-button-trailing-space: 15px;
  --md-text-button-label-text-size: 0.84375rem;
  --md-text-button-label-text-weight: 500;
  --md-text-button-label-text-color: var(--md-sys-color-on-surface-variant);
  --md-text-button-hover-label-text-color: var(--md-sys-color-on-surface);
  --md-text-button-focus-label-text-color: var(--md-sys-color-on-surface);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-on-surface);
  --md-text-button-hover-state-layer-color: var(--md-sys-color-on-surface);
  --md-text-button-pressed-state-layer-color: var(--md-sys-color-primary);
}

.admin-list-toolbar__tab--active {
  --md-text-button-label-text-weight: 600;
  --md-text-button-label-text-color: var(--md-sys-color-on-secondary-container);
  --md-text-button-hover-label-text-color: var(--md-sys-color-on-secondary-container);
  --md-text-button-focus-label-text-color: var(--md-sys-color-on-secondary-container);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-on-secondary-container);
  --md-text-button-hover-state-layer-opacity: 0;
  --md-text-button-focus-state-layer-opacity: 0;
  --md-text-button-pressed-state-layer-color: var(--md-sys-color-on-secondary-container);
  --md-text-button-pressed-state-layer-opacity: 0.08;
}

.admin-list-toolbar__tab-content {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.admin-list-toolbar__badge {
  display: inline-flex;
  height: 18px;
  min-width: 18px;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  padding-inline: 6px;
  background-color: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  transition:
    background-color var(--ui-duration-fast, 160ms) var(--md-motion-emphasized),
    color var(--ui-duration-fast, 160ms) var(--md-motion-emphasized);
}

.admin-list-toolbar__badge--active {
  background-color: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
}

.admin-list-toolbar__meta {
  display: flex;
  min-width: 0;
  flex: 0 1 auto;
  margin-inline-start: auto;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding-block: 2px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 12px;
  white-space: nowrap;
}

.admin-list-toolbar__extra {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.admin-list-toolbar__search {
  width: clamp(13rem, 20vw, 18rem);
}

.admin-list-toolbar__filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  border-top: 1px solid rgba(121, 116, 126, 0.14);
  padding: 8px 16px;
}

@media (prefers-reduced-motion: reduce) {
  .admin-list-toolbar__glider--animated,
  .admin-list-toolbar__badge {
    transition: none;
  }
}

@supports (color: color-mix(in srgb, red, blue)) {
  .admin-list-toolbar {
    border-bottom-color: color-mix(in srgb, var(--md-sys-color-outline-variant) 36%, transparent);
  }

  .admin-list-toolbar__filters {
    border-top-color: color-mix(in srgb, var(--md-sys-color-outline-variant) 36%, transparent);
  }
}

@media (max-width: 767.98px) {
  .admin-list-toolbar:not(.admin-list-toolbar--compact) .admin-list-toolbar__bar {
    flex-direction: column;
    align-items: stretch;
    gap: 0;
    padding: 0;
  }

  .admin-list-toolbar--compact .admin-list-toolbar__bar {
    flex-wrap: wrap;
    gap: 8px;
    min-height: 48px;
    padding: 8px 12px;
  }

  .admin-list-toolbar--compact.admin-list-toolbar--searchable .admin-list-toolbar__heading {
    display: none;
  }

  .admin-list-toolbar__tabs {
    width: 100%;
    padding: 7px 10px;
  }

  .admin-list-toolbar__tab {
    --md-text-button-container-height: 34px;
    --md-text-button-leading-space: 13px;
    --md-text-button-trailing-space: 13px;
  }

  .admin-list-toolbar:not(.admin-list-toolbar--compact) .admin-list-toolbar__meta {
    width: 100%;
    margin-inline-start: 0;
    justify-content: flex-end;
    border-top: 1px solid rgba(121, 116, 126, 0.14);
    padding: 8px 12px;
  }

  .admin-list-toolbar:not(.admin-list-toolbar--compact) .admin-list-toolbar__extra {
    margin-inline-end: auto;
  }

  @supports (color: color-mix(in srgb, red, blue)) {
    .admin-list-toolbar:not(.admin-list-toolbar--compact) .admin-list-toolbar__meta {
      border-top-color: color-mix(in srgb, var(--md-sys-color-outline-variant) 36%, transparent);
    }
  }

  .admin-list-toolbar--compact .admin-list-toolbar__meta {
    flex: 1 1 auto;
    padding-block: 0;
  }

  .admin-list-toolbar__search {
    min-width: 0;
    width: auto;
    flex: 1 1 0%;
  }

  .admin-list-toolbar__filters {
    padding: 8px 12px;
  }
}
</style>
