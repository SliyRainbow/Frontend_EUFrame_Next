<script setup lang="ts">
/**
 * 侧栏与顶栏：侧栏入口的先后与显隐、进站时收不收起、自己加的快捷入口；顶栏上哪些按钮显示。
 *
 * 快捷入口只能指向本站的页面：最省事的是先打开那一页，再点「把当前页面加进来」。
 */
import { computed } from 'vue'
import { useI18n, useRoute } from '#imports'
import ThemeOrderList from '../ThemeOrderList.vue'
import { navigationGroups } from '../../../config/navigation'
import { orderByPreference, SHORTCUT_ICONS, TOPBAR_ACTIONS, shortcutIcon, showsTopbarAction, type TopbarAction } from '../../../features/theme/model/theme-layout'
import {
  MAX_SHORTCUTS,
  SHORTCUT_LABEL_MAX_LENGTH,
  SHORTCUT_PATH_MAX_LENGTH,
  shortcutProblem,
  type SidebarLayout,
  type SidebarShortcut,
  type TopbarLayout
} from '../../../features/theme/model/theme-settings'
import { selectedOf, textOf } from '../../../utils/control-value'

const sidebar = defineModel<SidebarLayout>('sidebar', { required: true })
const topbar = defineModel<TopbarLayout>('topbar', { required: true })

const { t } = useI18n()
const route = useRoute()

/** 顶栏按钮的文案键（标识里的连字符不进 i18n 键） */
const TOPBAR_LABELS: Record<TopbarAction, string> = {
  'check-in': 'theme.topbar.actions.checkIn',
  'cart': 'theme.topbar.actions.cart',
  'notifications': 'theme.topbar.actions.notifications',
  'upload': 'theme.topbar.actions.upload'
}

const groups = computed(() => navigationGroups.map(group => ({
  key: group.key,
  label: t(group.labelKey),
  entries: group.items.map(item => ({ key: item.key, label: t(item.labelKey), icon: item.icon }))
})))

const iconOptions = computed(() => (Object.keys(SHORTCUT_ICONS) as (keyof typeof SHORTCUT_ICONS)[])
  .map(value => ({ value, label: t(`theme.sidebar.icons.${value}`) })))

/** 一组里排好之后，整份先后 = 各组按现在的先后接起来（只换了这一组）。 */
function reorderGroup(groupKey: string, keys: string[]) {
  const order = groups.value.flatMap(group => (group.key === groupKey
    ? keys
    : orderByPreference(group.entries, sidebar.value.order).map(entry => entry.key)))
  sidebar.value = { ...sidebar.value, order }
}

function setShortcuts(shortcuts: SidebarShortcut[]) {
  sidebar.value = { ...sidebar.value, shortcuts }
}

function updateShortcut(index: number, patch: Partial<SidebarShortcut>) {
  setShortcuts(sidebar.value.shortcuts.map((shortcut, at) => (at === index ? { ...shortcut, ...patch } : shortcut)))
}

/** 把正在看的这一页加进来：名字取页面标题里站名之前的那段。 */
function addCurrentPage() {
  if (sidebar.value.shortcuts.length >= MAX_SHORTCUTS) return
  const title = (typeof document === 'undefined' ? '' : document.title).split(' - ')[0]?.trim() ?? ''
  const label = [...(title || t('theme.sidebar.newShortcut'))].slice(0, SHORTCUT_LABEL_MAX_LENGTH).join('')
  setShortcuts([...sidebar.value.shortcuts, { label, path: route.fullPath, icon: 'star' }])
}

function addBlank() {
  if (sidebar.value.shortcuts.length >= MAX_SHORTCUTS) return
  setShortcuts([...sidebar.value.shortcuts, { label: t('theme.sidebar.newShortcut'), path: '/', icon: 'link' }])
}

function toggleTopbar(event: Event, action: TopbarAction) {
  const shown = selectedOf(event)
  const hidden = topbar.value.hidden.filter(key => key !== action)
  topbar.value = { hidden: shown ? hidden : [...hidden, action] }
}
</script>

<template>
  <section data-testid="theme-layout-section" class="space-y-6">
    <div class="space-y-3">
      <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ t('theme.sidebar.entries') }}</p>
      <div v-for="group in groups" :key="group.key" class="space-y-1.5">
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ group.label }}</p>
        <ThemeOrderList
          :entries="group.entries"
          :order="sidebar.order"
          :hidden="sidebar.hidden"
          :test-id-prefix="`theme-sidebar-${group.key}`"
          @update:order="keys => reorderGroup(group.key, keys)"
          @update:hidden="hidden => (sidebar = { ...sidebar, hidden })"
        />
      </div>
      <label class="flex cursor-pointer items-center justify-between gap-3 text-sm text-[var(--md-sys-color-on-surface)]">
        {{ t('theme.sidebar.collapsed') }}
        <md-switch
          data-testid="theme-sidebar-collapsed"
          :selected="sidebar.collapsed || undefined"
          @change="sidebar = { ...sidebar, collapsed: selectedOf($event) }"
        />
      </label>
    </div>

    <div class="space-y-3">
      <div class="space-y-1">
        <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ t('theme.sidebar.shortcuts') }}</p>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('theme.sidebar.shortcutsHint', { max: MAX_SHORTCUTS }) }}</p>
      </div>
      <div
        v-for="(shortcut, index) in sidebar.shortcuts"
        :key="index"
        :data-testid="`theme-shortcut-${index}`"
        class="space-y-2 rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)] p-3"
      >
        <div class="flex items-center gap-2">
          <UIcon :name="shortcutIcon(shortcut.icon)" class="size-5 shrink-0 text-[var(--md-sys-color-primary)]" />
          <md-outlined-text-field
            :data-testid="`theme-shortcut-${index}-label`"
            class="min-w-0 flex-1"
            :label="t('theme.sidebar.shortcutLabel')"
            :value="shortcut.label"
            :maxlength="SHORTCUT_LABEL_MAX_LENGTH"
            :error="shortcutProblem(shortcut) === 'label' || undefined"
            :error-text="shortcutProblem(shortcut) === 'label' ? t('theme.sidebar.labelProblem', { max: SHORTCUT_LABEL_MAX_LENGTH }) : undefined"
            @input="updateShortcut(index, { label: textOf($event) })"
          />
          <md-icon-button
            :data-testid="`theme-shortcut-${index}-remove`"
            :aria-label="t('theme.sidebar.removeShortcut')"
            @click="setShortcuts(sidebar.shortcuts.filter((_, at) => at !== index))"
          >
            <UIcon name="i-lucide-trash-2" class="size-4" />
          </md-icon-button>
        </div>
        <md-outlined-text-field
          :data-testid="`theme-shortcut-${index}-path`"
          class="w-full"
          :label="t('theme.sidebar.shortcutPath')"
          :value="shortcut.path"
          :maxlength="SHORTCUT_PATH_MAX_LENGTH"
          :error="shortcutProblem(shortcut) === 'path' || undefined"
          :error-text="shortcutProblem(shortcut) === 'path' ? t('theme.sidebar.pathProblem') : undefined"
          @input="updateShortcut(index, { path: textOf($event).trim() })"
        />
        <md-outlined-select
          :data-testid="`theme-shortcut-${index}-icon`"
          class="w-full"
          :label="t('theme.sidebar.shortcutIcon')"
          :value="shortcut.icon ?? 'link'"
          @change="updateShortcut(index, { icon: textOf($event) })"
        >
          <md-select-option v-for="option in iconOptions" :key="option.value" :value="option.value">
            <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- Material Web 的选项文字放在原生具名插槽 headline 里 -->
            <div slot="headline">{{ option.label }}</div>
          </md-select-option>
        </md-outlined-select>
      </div>
      <div class="flex flex-wrap gap-2">
        <md-outlined-button
          data-testid="theme-shortcut-add-current"
          :disabled="sidebar.shortcuts.length >= MAX_SHORTCUTS || undefined"
          @click="addCurrentPage"
        >
          {{ t('theme.sidebar.addCurrentPage') }}
        </md-outlined-button>
        <md-text-button
          data-testid="theme-shortcut-add"
          :disabled="sidebar.shortcuts.length >= MAX_SHORTCUTS || undefined"
          @click="addBlank"
        >
          {{ t('theme.sidebar.addShortcut') }}
        </md-text-button>
      </div>
    </div>

    <div class="space-y-2">
      <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ t('theme.topbar.title') }}</p>
      <label
        v-for="action in TOPBAR_ACTIONS"
        :key="action"
        class="flex cursor-pointer items-center justify-between gap-3 text-sm text-[var(--md-sys-color-on-surface)]"
      >
        {{ t(TOPBAR_LABELS[action]) }}
        <md-switch
          :data-testid="`theme-topbar-${action}`"
          :selected="showsTopbarAction(topbar, action) || undefined"
          @change="toggleTopbar($event, action)"
        />
      </label>
    </div>
  </section>
</template>
