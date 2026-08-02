<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { useColorMode, useI18n, useRoute } from '#imports'
import { navigationGroups as defaultGroups } from '../../config/navigation'
import type { LocaleCode, NavigationGroup, NavigationItem, ThemeMode } from '../../types/layout'
import UserMenu from './UserMenu.vue'
import ClickTilt from '../content/ui/ClickTilt.vue'
import { useSiteSettings } from '../../composables/system/useSiteSettings'

/**
 * 侧栏。
 *
 * `groups` 决定渲染哪些导航项；不传时回落到全站默认 [navigationGroups](../../config/navigation.ts)。
 * 不同 layout（如 admin）通过传入自己的导航集来复用同一份侧栏外壳，避免另起一套布局。
 *
 * `brandLabelKey` 给品牌区做一层 i18n key 注入：默认显示 `app.name`（站点名），
 * admin layout 改成 `admin.brand` 之类的标签即可。
 */
const props = defineProps<{
  collapsed: boolean
  groups?: NavigationGroup[]
  brandLabelKey?: string
}>()

const emit = defineEmits<{
  toggleCollapse: []
}>()

const { t, locale, setLocale } = useI18n()
const colorMode = useColorMode()
const route = useRoute()
const { site } = useSiteSettings()
const brandName = computed(() => props.brandLabelKey ? t(props.brandLabelKey) : site.value.siteName)
// Keep the bundled brand mark as the default so the sidebar never falls back
// to the browser favicon when public site settings do not provide a logo.
const brandLogo = computed(() => site.value.logoUrl?.trim() || '/logo.png')

const resolvedGroups = computed(() => props.groups ?? defaultGroups)

/**
 * Use paired MDI icons for navigation state: outline icons are the resting
 * state and filled icons are the active state.
 */
const sidebarIconVariants: Record<string, { linear: string; filled: string }> = {
  'i-lucide-house': { linear: 'i-lucide-house-outline', filled: 'i-lucide-house-filled' },
  'i-lucide-video': { linear: 'i-lucide-video-outline', filled: 'i-lucide-video-filled' },
  'i-lucide-music': { linear: 'i-lucide-music-note-outline', filled: 'i-lucide-music-note-filled' },
  'i-lucide-image': { linear: 'i-lucide-image-outline', filled: 'i-lucide-image-filled' },
  'i-lucide-book-open': { linear: 'i-lucide-book-open', filled: 'i-lucide-book-open-filled' },
  'i-lucide-gamepad-2': { linear: 'i-lucide-gamepad-2', filled: 'i-lucide-gamepad-2-filled' },
  'i-lucide-message-square': { linear: 'i-lucide-message-square', filled: 'i-lucide-message-square-filled' },
  'i-lucide-shopping-bag': { linear: 'i-lucide-shopping-bag', filled: 'i-lucide-shopping-bag-filled' },
  'i-lucide-layout-dashboard': { linear: 'i-lucide-layout-dashboard', filled: 'i-lucide-layout-dashboard-filled' },
  'i-lucide-users': { linear: 'i-lucide-users', filled: 'i-lucide-users-filled' },
  'i-lucide-file-check': { linear: 'i-lucide-file-check', filled: 'i-lucide-file-check-filled' },
  'i-lucide-trending-up': { linear: 'i-lucide-trending-up-outline', filled: 'i-lucide-trending-up-filled' },
  'i-lucide-globe': { linear: 'i-lucide-globe-outline', filled: 'i-lucide-globe-filled' },
  'i-lucide-toggle-right': { linear: 'i-lucide-toggle-right', filled: 'i-lucide-toggle-right-filled' },
  'i-lucide-user-cog': { linear: 'i-lucide-user-cog', filled: 'i-lucide-user-cog-filled' },
  'i-lucide-hard-drive': { linear: 'i-lucide-hard-drive-outline', filled: 'i-lucide-hard-drive-filled' },
  'i-lucide-mail': { linear: 'i-lucide-mail-outline', filled: 'i-lucide-mail-filled' },
  'i-lucide-log-in': { linear: 'i-lucide-log-in-outline', filled: 'i-lucide-log-in-filled' },
  'i-lucide-megaphone': { linear: 'i-lucide-megaphone', filled: 'i-lucide-megaphone-filled' }
}

function sidebarIcon(item: NavigationItem, active: boolean): string {
  const variants = sidebarIconVariants[item.icon]
  return variants ? variants[active ? 'filled' : 'linear'] : item.icon
}
/**
 * 可展开二级菜单。
 *
 * `openKeys` 记录当前展开的一级项；进入某个父项的子路由时自动展开（见下方 watch），
 * 用户也可手动点父项标题切换。折叠态侧栏不展开子菜单（只剩图标），父项退化为直达链接。
 */
const openKeys = reactive(new Set<string>())

function hasChildren(item: NavigationItem): boolean {
  return !!item.children && item.children.length > 0
}

/** 当前路由是否落在该父项（含其任一子项）之下。 */
function isParentActive(item: NavigationItem): boolean {
  return route.path === item.to || route.path.startsWith(`${item.to}/`)
}

function toggleItem(item: NavigationItem) {
  if (openKeys.has(item.key)) openKeys.delete(item.key)
  else openKeys.add(item.key)
}

// 路由变化时自动展开命中的父项（首次立即执行），保证刷新 / 直达子路由也处于展开态。
watch(
  () => route.path,
  () => {
    for (const group of resolvedGroups.value) {
      for (const item of group.items) {
        if (hasChildren(item) && isParentActive(item)) openKeys.add(item.key)
      }
    }
  },
  { immediate: true }
)

const theme = computed<ThemeMode>(() => {
  const preference = colorMode.preference
  return preference === 'dark' || preference === 'system' ? preference : 'light'
})

async function changeLocale(value: LocaleCode) {
  await setLocale(value)
}

function changeTheme(value: ThemeMode) {
  colorMode.preference = value
}
</script>

<template>
  <aside
    data-testid="app-sidebar"
    :data-collapsed="String(collapsed)"
    :class="[
      'relative z-50 flex h-full min-h-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900',
      collapsed ? 'overflow-hidden lg:overflow-visible' : 'overflow-hidden'
    ]"
  >
    <div
      data-testid="sidebar-brand"
      :class="[
        'flex h-16 items-center border-b border-slate-100 dark:border-slate-800',
        collapsed ? 'justify-center gap-1 px-2' : 'gap-3 px-4'
      ]"
    >
      <div
        v-show="!collapsed"
        data-testid="sidebar-logo"
        :style="{ width: collapsed ? '2rem' : '8rem' }"
        :class="[
          'flex shrink-0 items-center overflow-hidden',
          collapsed ? 'size-8' : 'size-9'
        ]"
      >
        <img
          :src="brandLogo"
          :alt="brandName"
          :class="collapsed ? 'h-full w-auto max-w-none object-cover object-left' : 'size-full object-contain object-left'"
          @error="($event.currentTarget as HTMLImageElement).src = '/logo.png'"
        >
      </div>
      <Transition name="sidebar-detail">
        <div v-if="!collapsed" data-testid="sidebar-brand-name" aria-hidden="true" class="sr-only min-w-0 flex-1 truncate text-lg font-extrabold text-blue-600">
          {{ brandName }}
        </div>
      </Transition>
      <ClickTilt :class="collapsed ? '' : 'ml-auto'">
        <button
          data-testid="sidebar-toggle"
          type="button"
          :class="[
            'grid place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800',
            collapsed ? 'ml-0 size-7' : 'size-8'
          ]"
          :aria-label="collapsed ? 'Expand sidebar' : 'Collapse sidebar'"
          @click="emit('toggleCollapse')"
        >
          <UIcon :name="collapsed ? 'i-lucide-chevron-right' : 'i-lucide-chevron-left'" class="size-4" />
        </button>
      </ClickTilt>
    </div>

    <nav class="min-h-0 flex-1 overflow-y-auto px-3 py-4">
      <section v-for="group in resolvedGroups" :key="group.key" class="mb-5">
        <Transition name="sidebar-detail">
          <div v-if="!collapsed" class="px-2 pb-2.5 text-xs font-bold uppercase tracking-wide text-slate-400">
            {{ t(group.labelKey) }}
          </div>
        </Transition>
        <template v-for="item in group.items" :key="item.key">
          <!-- 有二级菜单且侧栏展开：父项为可折叠头 + 缩进的子项列表 -->
          <div v-if="hasChildren(item) && !collapsed" class="mb-1.5">
            <ClickTilt stretch>
              <button
                type="button"
                :data-nav-key="item.key"
                :data-active="isParentActive(item) ? 'true' : 'false'"
                :aria-expanded="openKeys.has(item.key)"
                :class="[
                  'flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[0.9375rem] transition-colors duration-150 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-slate-800',
                  isParentActive(item)
                    ? 'bg-[var(--md-sys-color-secondary-container)] font-semibold text-slate-600 dark:text-slate-300'
                    : 'text-slate-600 dark:text-slate-300'
                ]"
                @click="toggleItem(item)"
              >
                <UIcon
                  data-testid="sidebar-icon"
                  :data-icon-variant="isParentActive(item) ? 'filled' : 'linear'"
                  :name="sidebarIcon(item, isParentActive(item))"
                  class="size-5 shrink-0"
                />
                <span class="min-w-0 flex-1 truncate">{{ t(item.labelKey) }}</span>
                <UIcon
                  name="i-lucide-chevron-down"
                  :class="['size-4 shrink-0 transition-transform duration-200', openKeys.has(item.key) ? 'rotate-180' : '']"
                />
              </button>
            </ClickTilt>
            <Transition name="sidebar-submenu">
              <div
                v-show="openKeys.has(item.key)"
                :data-nav-submenu="item.key"
                class="mt-1 ml-5 space-y-1 border-l border-slate-200 pl-2 dark:border-slate-700"
              >
                <ClickTilt stretch>
                  <NuxtLink
                    v-for="child in item.children"
                    :key="child.key"
                    :to="child.to"
                    :data-nav-key="child.key"
                    :aria-label="t(child.labelKey)"
                    class="flex h-9 items-center rounded-lg px-3 text-sm text-slate-500 transition-colors duration-150 hover:bg-blue-50 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800"
                    active-class="bg-[var(--md-sys-color-secondary-container)] font-semibold"
                  >
                    <span class="truncate">{{ t(child.labelKey) }}</span>
                  </NuxtLink>
                </ClickTilt>
              </div>
            </Transition>
          </div>

          <!-- 叶子项，或折叠态（父项退化为图标直达链接） -->
          <ClickTilt v-else stretch class="mb-1.5">
            <NuxtLink
              :to="item.to"
              :data-nav-key="item.key"
              :aria-label="t(item.labelKey)"
              :class="[
                'flex h-11 items-center rounded-xl text-[0.9375rem] text-slate-600 transition-colors duration-150 hover:bg-blue-50 hover:text-blue-600 dark:text-slate-300 dark:hover:bg-slate-800',
                collapsed ? 'justify-center px-0' : 'gap-3 px-3'
              ]"
              active-class="bg-[var(--md-sys-color-secondary-container)] font-semibold"
            >
              <UIcon
                data-testid="sidebar-icon"
                :data-icon-variant="isParentActive(item) ? 'filled' : 'linear'"
                :name="sidebarIcon(item, isParentActive(item))"
                class="size-5 shrink-0"
              />
              <Transition name="sidebar-detail">
                <span v-if="!collapsed" class="truncate">{{ t(item.labelKey) }}</span>
              </Transition>
            </NuxtLink>
          </ClickTilt>
        </template>
      </section>
    </nav>

    <UserMenu
      :collapsed="collapsed"
      :locale="locale as LocaleCode"
      :theme="theme"
      @change-locale="changeLocale"
      @change-theme="changeTheme"
    />
  </aside>
</template>

<style scoped>
.sidebar-detail-enter-active,
.sidebar-detail-leave-active {
  transition: opacity 160ms ease, transform 160ms ease;
}

.sidebar-detail-enter-from,
.sidebar-detail-leave-to {
  opacity: 0;
  transform: translateX(-0.25rem);
}

/* 二级菜单展开/收起：opacity 淡入淡出 + max-height 高度展开。
   max-height 上限取 480px（可容纳 10+ 个子项），超出会被裁切，因此留足余量。 */
.sidebar-submenu-enter-active,
.sidebar-submenu-leave-active {
  overflow: hidden;
  transition: opacity 200ms ease, transform 200ms ease, max-height 260ms ease;
}

.sidebar-submenu-enter-from,
.sidebar-submenu-leave-to {
  opacity: 0;
  transform: translateY(-0.25rem);
  max-height: 0;
}

.sidebar-submenu-enter-to,
.sidebar-submenu-leave-from {
  max-height: 480px;
}

@media (prefers-reduced-motion: reduce) {
  .sidebar-detail-enter-active,
  .sidebar-detail-leave-active,
  .sidebar-submenu-enter-active,
  .sidebar-submenu-leave-active {
    transition: none;
  }
}
</style>
