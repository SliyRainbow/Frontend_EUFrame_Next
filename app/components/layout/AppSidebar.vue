<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { useColorMode, useI18n, useRoute } from '#imports'
import { navigationGroups as defaultGroups } from '../../config/navigation'
import type { LocaleCode, NavigationChild, NavigationGroup, NavigationItem, ThemeMode } from '../../types/layout'
import UserMenu from './UserMenu.vue'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { safeImageUrl } from '../../composables/ui/useSafeUrl'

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
  /** `NavigationItem.badgeKey` → 待办数。侧栏只查表渲染，不关心数字从哪来。 */
  badges?: Record<string, number>
}>()

const emit = defineEmits<{
  toggleCollapse: []
  navigate: []
}>()

const { t, locale, setLocale } = useI18n()
const colorMode = useColorMode()
const route = useRoute()
const { site } = useSiteSettings()
const brandName = computed(() => props.brandLabelKey ? t(props.brandLabelKey) : site.value.siteName)
// Keep the bundled brand mark as the default so the sidebar never falls back
// to the browser favicon when public site settings do not provide a logo.
const brandLogo = computed(() => safeImageUrl(site.value.logoUrl, '/logo.png'))
// 收展按钮的可读名：折叠时是「展开」，展开时是「收起」，同时用作悬停提示
const toggleLabel = computed(() => t(props.collapsed ? 'nav.expandSidebar' : 'nav.collapseSidebar'))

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

/** 该项的待办数；没有配 badgeKey、查不到、或为 0 时不显示角标。 */
function badgeCount(item: NavigationItem): number {
  if (!item.badgeKey) return 0
  return props.badges?.[item.badgeKey] ?? 0
}

/** 三位数以上收敛成 99+，避免角标把菜单文字挤没。 */
function badgeLabel(count: number): string {
  return count > 99 ? '99+' : String(count)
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

/**
 * 当前路由是否落在该父项（含其任一子项）之下。
 * 子项不一定在父项路径之下：一组设置的父项直达第一项，其余几项与它是平级路径。
 */
function isParentActive(item: NavigationItem): boolean {
  if (route.path === item.to || route.path.startsWith(`${item.to}/`)) return true
  return item.children?.some(child => child.to.split('?')[0] === route.path) ?? false
}

function routeQueryValue(key: string): string | undefined {
  const value = route.query[key]
  const resolved = Array.isArray(value) ? value[0] : value
  return resolved ?? undefined
}

/** 一级项的文案：用户起的名字（主题里的快捷入口）原样显示，其余走 i18n 键。 */
function itemLabel(item: NavigationItem): string {
  return item.label ?? t(item.labelKey)
}

/** 动态子项（子分类）用已解析的 label；静态子项用 i18n 键。 */
function childLabel(child: NavigationChild): string {
  return child.label ?? (child.labelKey ? t(child.labelKey) : '')
}

function isChildActive(child: NavigationChild): boolean {
  const [path] = child.to.split('?')
  if (route.path !== path) return false
  if (child.absentQuery?.some(key => routeQueryValue(key) !== undefined)) return false
  if (!child.activeQuery) return true
  return Object.entries(child.activeQuery).every(([key, value]) => routeQueryValue(key) === value)
}

function toggleItem(item: NavigationItem) {
  if (openKeys.has(item.key)) openKeys.delete(item.key)
  else openKeys.add(item.key)
}

/** 供箭头按钮的 aria-controls 指向对应的子菜单容器。 */
function submenuId(item: NavigationItem): string {
  return `sidebar-submenu-${item.key}`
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
      'overflow-hidden lg:overflow-visible'
    ]"
  >
    <div
      data-testid="sidebar-brand"
      :class="[
        'sidebar-brand flex h-16 items-center overflow-hidden border-b border-slate-100 dark:border-slate-800',
        collapsed ? 'sidebar-brand--rail' : 'gap-3 px-4'
      ]"
    >
      <!-- 不 v-show：收展时让 logo 的宽度和透明度一起走完动画，按钮才会平移到中间，而不是瞬间换位 -->
      <div
        data-testid="sidebar-logo"
        :data-rail="String(collapsed)"
        :aria-hidden="collapsed ? 'true' : undefined"
        class="sidebar-brand__logo flex size-9 shrink-0 items-center overflow-hidden"
      >
        <img
          :src="brandLogo"
          :alt="brandName"
          class="size-full object-contain object-left"
          @error="($event.currentTarget as HTMLImageElement).src = '/logo.png'"
        >
      </div>
      <Transition name="sidebar-detail">
        <div v-if="!collapsed" data-testid="sidebar-brand-name" aria-hidden="true" class="sr-only min-w-0 flex-1 truncate text-lg font-extrabold text-blue-600">
          {{ brandName }}
        </div>
      </Transition>
      <md-filled-icon-button
        data-testid="sidebar-toggle"
        type="button"
        class="sidebar-toggle ml-auto"
        :title="toggleLabel"
        :aria-label="toggleLabel"
        @click="emit('toggleCollapse')"
      >
        <!-- 同一个图标转 180°：折叠态朝右（提示展开），展开态朝左（提示收起） -->
        <UIcon
          name="i-lucide-chevron-left"
          :class="['sidebar-toggle__icon', collapsed ? 'sidebar-toggle__icon--rail' : '']"
        />
      </md-filled-icon-button>
    </div>

    <nav class="sidebar-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-4">
      <section v-for="group in resolvedGroups" :key="group.key" class="mb-5">
        <!-- 分组标题跟着收成 0 高度，而不是直接 v-if 拔掉：拔掉会让下面整列导航瞬间上移 -->
        <div
          :aria-hidden="collapsed ? 'true' : undefined"
          class="sidebar-group-title px-2 pb-2.5 text-xs font-bold uppercase tracking-wide text-slate-400"
          :class="{ 'sidebar-group-title--rail': collapsed }"
        >
          {{ t(group.labelKey) }}
        </div>
        <template v-for="item in group.items" :key="item.key">
          <!--
            有二级菜单：一行拆成两个点击区。

            标签区是直达链接，点击进入分区首页（等价于子菜单里的「全部分类」），
            省掉「先展开再点全部」这一步；右侧箭头是独立按钮，只负责收展。
            整行做成一个按钮会让父项失去直达能力。

            折叠态不再换一套 DOM（原来父项会整体换成图标链接，收展时等于闪一下），
            而是复用同一行：文字与箭头收起，只留居中图标。

            进入分区后由 route.path 的 watch 自动展开子菜单，因此链接本身不需要
            再手动开合。
          -->
          <div v-if="hasChildren(item)" class="mb-1.5">
            <div class="flex items-center gap-1">
              <NuxtLink
                :to="item.to"
                :data-nav-key="item.key"
                :aria-label="itemLabel(item)"
                :data-active="isParentActive(item) ? 'true' : 'false'"
                :class="[
                  'sidebar-row relative flex h-11 min-w-0 flex-1 items-center justify-center rounded-xl text-left text-[0.9375rem] hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-slate-800',
                  collapsed ? 'gap-0 px-0' : 'gap-3 px-3',
                  isParentActive(item)
                    ? 'bg-[var(--md-sys-color-secondary-container)] font-semibold text-slate-600 dark:text-slate-300'
                    : 'text-slate-600 dark:text-slate-300'
                ]"
                @click="emit('navigate')"
              >
                <UIcon
                  data-testid="sidebar-icon"
                  :data-icon-variant="isParentActive(item) ? 'filled' : 'linear'"
                  :name="sidebarIcon(item, isParentActive(item))"
                  class="size-5 shrink-0"
                />
                <span
                  :aria-hidden="collapsed ? 'true' : undefined"
                  class="sidebar-label min-w-0 flex-1 truncate"
                  :class="{ 'sidebar-label--rail': collapsed }"
                >{{ itemLabel(item) }}</span>
                <span
                  v-if="badgeCount(item) > 0"
                  :data-nav-badge="item.key"
                  :aria-label="t('admin.nav.pendingCount', { count: badgeCount(item) })"
                  :class="collapsed
                    ? 'absolute right-2.5 top-2 size-2 rounded-full bg-red-500 ring-2 ring-white dark:ring-slate-900'
                    : 'grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold leading-none text-white'"
                >
                  {{ collapsed ? '' : badgeLabel(badgeCount(item)) }}
                </span>
              </NuxtLink>
              <Transition name="sidebar-detail">
                <button
                  v-if="!collapsed"
                  type="button"
                  :data-nav-toggle="item.key"
                  :aria-expanded="openKeys.has(item.key)"
                  :aria-controls="submenuId(item)"
                  :aria-label="t('nav.toggleSubmenu', { name: itemLabel(item) })"
                  class="grid h-11 w-8 shrink-0 place-items-center rounded-xl text-slate-500 transition-colors duration-150 hover:bg-blue-50 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800"
                  @click="toggleItem(item)"
                >
                  <UIcon
                    name="i-lucide-chevron-down"
                    :class="['size-4 shrink-0 transition-transform duration-200', openKeys.has(item.key) ? 'rotate-180' : '']"
                  />
                </button>
              </Transition>
            </div>
            <Transition name="sidebar-submenu">
              <div
                v-show="openKeys.has(item.key) && !collapsed"
                :id="submenuId(item)"
                :data-nav-submenu="item.key"
                class="mt-1 ml-5 space-y-1 pl-2"
              >
                <NuxtLink
                  v-for="child in item.children"
                  :key="child.key"
                  :to="child.to"
                  :data-nav-key="child.key"
                  :aria-label="childLabel(child)"
                  :data-active="isChildActive(child) ? 'true' : 'false'"
                  :class="[
                    'flex h-9 items-center rounded-md px-3 text-sm text-slate-500 transition-colors duration-150 hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-primary)] dark:text-slate-400 dark:hover:bg-slate-800',
                    isChildActive(child) ? 'bg-[var(--md-sys-color-surface-container-high)] font-semibold text-[var(--md-sys-color-primary)]' : ''
                  ]"
                  @click="emit('navigate')"
                >
                  <span class="truncate">{{ childLabel(child) }}</span>
                </NuxtLink>
              </div>
            </Transition>
          </div>

          <!-- 叶子项 -->
          <NuxtLink
            v-else
            :to="item.to"
            :data-nav-key="item.key"
            :aria-label="itemLabel(item)"
            :class="[
              'sidebar-row relative mb-1.5 flex h-11 items-center justify-center rounded-xl text-[0.9375rem] text-slate-600 hover:bg-blue-50 hover:text-blue-600 dark:text-slate-300 dark:hover:bg-slate-800',
              collapsed ? 'gap-0 px-0' : 'gap-3 px-3'
            ]"
            active-class="bg-[var(--md-sys-color-secondary-container)] font-semibold"
            @click="emit('navigate')"
          >
            <UIcon
              data-testid="sidebar-icon"
              :data-icon-variant="isParentActive(item) ? 'filled' : 'linear'"
              :name="sidebarIcon(item, isParentActive(item))"
              class="size-5 shrink-0"
            />
            <span
              :aria-hidden="collapsed ? 'true' : undefined"
              class="sidebar-label min-w-0 flex-1 truncate"
              :class="{ 'sidebar-label--rail': collapsed }"
            >{{ itemLabel(item) }}</span>
            <!-- 折叠态只剩图标，放不下数字，退化成一个红点表示"这里有待办" -->
            <span
              v-if="badgeCount(item) > 0"
              :data-nav-badge="item.key"
              :aria-label="t('admin.nav.pendingCount', { count: badgeCount(item) })"
              :class="collapsed
                ? 'absolute right-2.5 top-2 size-2 rounded-full bg-red-500 ring-2 ring-white dark:ring-slate-900'
                : 'grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold leading-none text-white'"
            >
              {{ collapsed ? '' : badgeLabel(badgeCount(item)) }}
            </span>
          </NuxtLink>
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
/* 侧栏收展按钮：用 MD3 filled icon button，但把容器换成中性色——
   filled 默认的 primary 对「收 / 展侧栏」这种辅助动作太重，中性容器既有可见的
   点击面，又不会跟左侧品牌争注意力。悬停时容器上叠一层 primary 状态层、箭头同色加深。 */
.sidebar-toggle {
  --md-filled-icon-button-container-color: var(--md-sys-color-surface-container-high);
  --md-filled-icon-button-icon-color: var(--md-sys-color-on-surface-variant);
  --md-filled-icon-button-hover-icon-color: var(--md-sys-color-primary);
  --md-filled-icon-button-focus-icon-color: var(--md-sys-color-primary);
  --md-filled-icon-button-pressed-icon-color: var(--md-sys-color-primary);
  --md-filled-icon-button-hover-state-layer-color: var(--md-sys-color-primary);
  --md-filled-icon-button-pressed-state-layer-color: var(--md-sys-color-primary);
  --md-filled-icon-button-icon-size: 1.25rem;
  flex: none;
}

/* 折叠 / 展开只转箭头，不换图标——换图标是硬切，转过去能读成同一个控件的两个状态 */
.sidebar-toggle__icon {
  transition: transform 300ms var(--md-motion-emphasized);
}

.sidebar-toggle__icon--rail {
  transform: rotate(180deg);
}

@media (prefers-reduced-motion: reduce) {
  .sidebar-toggle__icon {
    transition: none;
  }
}

/*
 * 收展动画。
 *
 * 宽度由 AppShell 的 --sidebar-width 过渡驱动（340ms），这里负责让「里面的东西」
 * 用同一段时间跟着走，而不是在 t=0 瞬间换布局：
 *   - 品牌 logo 宽度 8rem → 0 且淡出，收展按钮因此平移到中/右侧，而不是跳过去；
 *   - 导航文字宽度收到 0（不是 v-if 拔掉），行内剩余空间随之变大，图标靠
 *     justify-center 连续地移到轨道中央；
 *   - 行的 padding / gap、分组标题的高度也一起过渡，避免整列跳一下。
 */
.sidebar-brand {
  transition:
    padding 300ms var(--md-motion-emphasized),
    gap 300ms var(--md-motion-emphasized);
}

.sidebar-brand__logo {
  width: 8rem;
  transition:
    width 300ms var(--md-motion-emphasized),
    opacity 200ms linear;
}

.sidebar-brand__logo[data-rail='true'] {
  width: 0;
  opacity: 0;
}

/*
 * 折叠态的右侧内边距 = (轨道宽 - 按钮宽) / 2：按钮靠 ml-auto 贴着右边，
 * 于是它正好落在 5.25rem 轨道的水平中线上。用内边距而不是 justify-center 换对齐，
 * 是因为内边距会跟着宽度一起过渡；换 justify 会在动画第一帧把按钮甩到中间去。
 */
.sidebar-brand--rail {
  gap: 0.25rem;
  padding-left: 0.5rem;
  padding-right: calc((5.25rem - 2.5rem) / 2);
}

.sidebar-row {
  transition:
    padding 300ms var(--md-motion-emphasized),
    gap 300ms var(--md-motion-emphasized),
    background-color 150ms ease,
    color 150ms ease;
}

.sidebar-label {
  max-width: 100%;
  transition:
    max-width 300ms var(--md-motion-emphasized),
    opacity 200ms linear;
}

.sidebar-label--rail {
  max-width: 0;
  opacity: 0;
}

.sidebar-group-title {
  max-height: 3rem;
  overflow: hidden;
  transition:
    max-height 300ms var(--md-motion-emphasized),
    opacity 160ms linear,
    padding 300ms var(--md-motion-emphasized);
}

.sidebar-group-title--rail {
  max-height: 0;
  padding-top: 0;
  padding-bottom: 0;
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .sidebar-brand,
  .sidebar-brand__logo,
  .sidebar-row,
  .sidebar-label,
  .sidebar-group-title {
    transition: none;
  }
}

/* 二级菜单展开时导航区会超出高度、触发滚动条。
   - scrollbar-gutter: stable 让滚动槽常驻，滚动条出现/消失都不再改变内容宽度，
     消除"展开子菜单时侧栏文字被向内挤压"的抖动；
   - 细化 + 半透明滑块，滚动条本身也不再突兀。 */
.sidebar-scroll {
  scrollbar-gutter: stable;
  scrollbar-width: thin;
  /* 与页面主滚动条（[data-testid="app-content"]）同一紫色 token，保持统一。 */
  scrollbar-color: var(--md-sys-color-primary) transparent;
}

.sidebar-scroll::-webkit-scrollbar {
  width: 6px;
}

.sidebar-scroll::-webkit-scrollbar-track {
  background: transparent;
}

.sidebar-scroll::-webkit-scrollbar-thumb {
  background-color: var(--md-sys-color-primary);
  border-radius: 9999px;
}

.sidebar-scroll::-webkit-scrollbar-thumb:hover {
  background-color: color-mix(in srgb, var(--md-sys-color-primary) 82%, black);
}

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
