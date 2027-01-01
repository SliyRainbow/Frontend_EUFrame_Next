<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useColorMode, useI18n, useRoute } from '#imports'
import { documentationRoutes } from '../../config/documentation'
import { navigationGroups as defaultGroups } from '../../config/navigation'
import type { AppShellMode, LocaleCode, NavigationChild, NavigationGroup, NavigationItem, ThemeMode } from '../../types/layout'
import UserMenu from './UserMenu.vue'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { prefersReducedMotion } from '../../composables/ui/useReducedMotion'
import { cleanRoutePath } from '../../utils/routePath'
import { safeImageUrl } from '../../utils/safeUrl'

/**
 * Blink / Chromium 在同一标签页软刷新（304 / MemoryCache 命中，`encodedBodySize === 0`）时，
 * 会直接复用同一个已停留在终态的 `SVGImage` 实例而不重置内部时间轴；
 * 而硬刷新、禁用缓存或重取（200，`encodedBodySize > 0`）时，浏览器已在首帧创建新 `SVGImage` 并开始播放。
 * 因此仅在确认为 `reload` 且命中旧 `MemoryCache` 实例（`encodedBodySize === 0`）时，才从本地 HTTP 缓存派生 `blob:`，
 * 既保证软刷新能重新书写，又绝不在已开始播放的场景中途打断重播。
 */
let reloadLogoObjectUrl: string | null = null
let reloadLogoPromise: Promise<string | null> | null = null

function resolveReloadedSvgTimelineUrl(): Promise<string | null> {
  if (typeof window === 'undefined') return Promise.resolve(null)
  if (prefersReducedMotion()) return Promise.resolve(null)
  const navEntry = performance.getEntriesByType?.('navigation')?.[0] as PerformanceNavigationTiming | undefined
  if (navEntry?.type !== 'reload') return Promise.resolve(null)

  const logoHref = new URL('/logo.svg', window.location.origin).href
  const resourceEntries = performance.getEntriesByName?.(logoHref, 'resource') as PerformanceResourceTiming[] | undefined
  const latestEntry = resourceEntries?.[resourceEntries.length - 1]
  if (latestEntry && latestEntry.encodedBodySize > 0) {
    return Promise.resolve(null)
  }

  if (reloadLogoObjectUrl) return Promise.resolve(reloadLogoObjectUrl)
  if (!reloadLogoPromise) {
    reloadLogoPromise = fetch('/logo.svg', { cache: 'force-cache' })
      .then(res => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!blob || typeof URL.createObjectURL !== 'function') return null
        reloadLogoObjectUrl = URL.createObjectURL(blob)
        return reloadLogoObjectUrl
      })
      .catch(() => null)
  }
  return reloadLogoPromise
}

/**
 * 侧栏。
 *
 * `groups` 决定渲染哪些导航项；不传时回落到全站默认 [navigationGroups](../../config/navigation.ts)。
 * 不同 layout（如 admin、merchant、creator）通过传入自己的导航集与品牌名复用同一份侧栏外壳。
 */
const props = defineProps<{
  collapsed: boolean
  groups?: NavigationGroup[]
  brandLabelKey?: string
  /** `NavigationItem.badgeKey` → 待办数。侧栏只查表渲染，不关心数字从哪来。 */
  badges?: Record<string, number>
  mode?: AppShellMode
  /** 可选外部持久化的展开分组集合，用于移动端抽屉卸载后保留手动展开状态。 */
  openKeys?: Set<string>
}>()

const emit = defineEmits<{
  toggleCollapse: []
  navigate: []
}>()

const { t, locale, setLocale } = useI18n()
const colorMode = useColorMode()
const route = useRoute()
const { site } = useSiteSettings()
const reloadedDefaultLogoUrl = ref<string | null>(null)
const logoLoadFailed = ref(false)
const siteBrandName = computed(() => site.value.siteName?.trim() || 'EUFrame')
const accessibleBrandLabel = computed(() =>
  props.brandLabelKey ? `${siteBrandName.value} · ${t(props.brandLabelKey)}` : siteBrandName.value
)
const configuredLogo = computed(() => {
  const configured = site.value.logoUrl?.trim()
  if (!configured) return ''
  return safeImageUrl(configured === '/logo.png' ? '/logo.svg' : configured, '')
})
watch(configuredLogo, () => {
  logoLoadFailed.value = false
})
const hasBrandLogo = computed(() => Boolean(configuredLogo.value) && !logoLoadFailed.value)
const brandLogo = computed(() =>
  configuredLogo.value === '/logo.svg' && reloadedDefaultLogoUrl.value
    ? reloadedDefaultLogoUrl.value
    : configuredLogo.value
)
const toggleLabel = computed(() => t(props.collapsed ? 'nav.expandSidebar' : 'nav.collapseSidebar'))

onMounted(() => {
  if (configuredLogo.value === '/logo.svg') {
    void resolveReloadedSvgTimelineUrl().then((blobUrl) => {
      if (blobUrl) reloadedDefaultLogoUrl.value = blobUrl
    })
  }
})

const resolvedGroups = computed(() => props.groups ?? defaultGroups)

/**
 * Use paired MDI icons for navigation state: outline icons are the resting
 * state and filled icons are the active state.
 */
const sidebarIconVariants: Record<string, { linear: string, filled: string }> = {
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

function badgeCount(item: NavigationItem | NavigationChild): number {
  if (!item.badgeKey) return 0
  return props.badges?.[item.badgeKey] ?? 0
}

function badgeLabel(count: number): string {
  return count > 99 ? '99+' : String(count)
}

const openKeys = props.openKeys ?? reactive(new Set<string>())
const WORKSPACE_ROOTS = new Set(['/', '/admin', '/merchant', '/creator'])

function hasChildren(item: NavigationItem): boolean {
  return !!item.children && item.children.length > 0
}

function matchesRoutePrefix(targetPath: string): boolean {
  if (WORKSPACE_ROOTS.has(targetPath)) return route.path === targetPath
  return route.path === targetPath || route.path.startsWith(`${targetPath}/`)
}

/** 收集侧栏所有显式登记的路径，避免父前缀（如 `/admin/content`）在兄弟子路由（如 `/admin/content/tags`）上误亮。 */
const allDeclaredPaths = computed<string[]>(() => {
  const paths = new Set<string>()
  for (const group of resolvedGroups.value) {
    for (const item of group.items) {
      paths.add(cleanRoutePath(item.to))
      for (const extra of item.activePaths ?? []) paths.add(cleanRoutePath(extra))
      for (const child of item.children ?? []) paths.add(cleanRoutePath(child.to))
    }
  }
  return [...paths]
})

function hasMoreSpecificSiblingMatch(targetPath: string, ownedPaths?: ReadonlySet<string>): boolean {
  return allDeclaredPaths.value.some(candidate =>
    !ownedPaths?.has(candidate)
    && candidate.length > targetPath.length
    && candidate.startsWith(`${targetPath}/`)
    && matchesRoutePrefix(candidate))
}

/**
 * 当前路由是否落在该父项（含其任一子项）之下。
 * 子项不一定在父项路径之下：一组设置的父项直达第一项，其余几项与它是平级路径。
 */
function isParentActive(item: NavigationItem): boolean {
  if (item.children?.some(child => isChildActive(child))) return true
  const path = cleanRoutePath(item.to)
  const owned = new Set([path, ...(item.children ?? []).map(child => cleanRoutePath(child.to))])
  return matchesRoutePrefix(path) && !hasMoreSpecificSiblingMatch(path, owned)
}

function isLeafActive(item: NavigationItem): boolean {
  const candidates = item.activePaths?.length
    ? item.activePaths.map(cleanRoutePath)
    : [cleanRoutePath(item.to)]
  const owned = new Set(candidates)
  return candidates.some(path => matchesRoutePrefix(path) && !hasMoreSpecificSiblingMatch(path, owned))
}

function routeQueryValue(key: string): string | undefined {
  const value = route.query[key]
  const resolved = Array.isArray(value) ? value[0] : value
  return resolved ?? undefined
}

function itemLabel(item: NavigationItem): string {
  return item.label ?? t(item.labelKey)
}

function childLabel(child: NavigationChild): string {
  return child.label ?? (child.labelKey ? t(child.labelKey) : '')
}

function isChildActive(child: NavigationChild): boolean {
  const path = cleanRoutePath(child.to)
  const matchesExactOrNested = route.path === path || (
    !WORKSPACE_ROOTS.has(path)
    && route.path.startsWith(`${path}/`)
    && !hasMoreSpecificSiblingMatch(path)
  )
  if (!matchesExactOrNested) return false
  if (child.absentQuery?.some(key => routeQueryValue(key) !== undefined)) return false
  if (!child.activeQuery) return true
  return Object.entries(child.activeQuery).every(([key, value]) => routeQueryValue(key) === value)
}

/** 侧栏子菜单严格由右侧箭头按钮手动收展（点击父级标签仅直达首子项路由并锁定父子激活态，不自动展开任何分组）。 */
watch(resolvedGroups, (groups) => {
  const validParentKeys = new Set<string>()
  for (const group of groups) {
    for (const item of group.items) {
      if (hasChildren(item)) validParentKeys.add(item.key)
    }
  }
  for (const key of [...openKeys]) {
    if (!validParentKeys.has(key)) openKeys.delete(key)
  }
})

function toggleItem(item: NavigationItem) {
  if (openKeys.has(item.key)) openKeys.delete(item.key)
  else openKeys.add(item.key)
}

function submenuId(item: NavigationItem): string {
  return `sidebar-submenu-${item.key}`
}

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

const showSidebarFooterLinks = computed(() => props.mode !== 'admin')
const contactEmail = computed(() => site.value.contactEmail?.trim() || '')
const sidebarLegalLinks = [
  { key: 'about', to: documentationRoutes.about, labelKey: 'footer.about' },
  { key: 'privacy', to: documentationRoutes.privacy, labelKey: 'footer.privacy' },
  { key: 'terms', to: documentationRoutes.terms, labelKey: 'footer.terms' }
] as const
const legalPaths = new Set<string>(sidebarLegalLinks.map(link => link.to))
const isDocumentationActive = computed(() =>
  (route.path === documentationRoutes.index || route.path.startsWith(`${documentationRoutes.index}/`))
  && !legalPaths.has(route.path))
</script>

<template>
  <aside
    data-testid="app-sidebar"
    :aria-label="t('nav.sidebarLabel')"
    :data-collapsed="String(collapsed)"
    :class="[
      'relative z-50 flex h-full min-h-0 flex-col bg-[var(--md-sys-color-surface-container-low)]',
      'overflow-hidden lg:overflow-visible'
    ]"
  >
    <div
      data-testid="sidebar-brand"
      :class="[
        'sidebar-brand flex h-16 items-center overflow-hidden',
        collapsed ? 'sidebar-brand--rail' : 'gap-2.5 px-4'
      ]"
    >
      <div
        v-if="hasBrandLogo"
        data-testid="sidebar-logo"
        :data-rail="String(collapsed)"
        :aria-hidden="collapsed ? 'true' : undefined"
        class="sidebar-brand__logo flex size-9 shrink-0 items-center overflow-hidden"
      >
        <img
          data-img-fade-ignore
          decoding="async"
          :src="brandLogo"
          :alt="accessibleBrandLabel"
          class="size-full object-contain object-left"
          @error="logoLoadFailed = true"
        >
      </div>
      <Transition name="sidebar-detail">
        <div
          v-if="!collapsed"
          data-testid="sidebar-brand-name"
          :aria-label="accessibleBrandLabel !== siteBrandName ? accessibleBrandLabel : undefined"
          :aria-hidden="hasBrandLogo ? 'true' : undefined"
          :class="[
            'min-w-0 flex-1 truncate text-lg font-extrabold text-[var(--md-sys-color-primary)]',
            hasBrandLogo ? 'sr-only' : ''
          ]"
        >
          {{ siteBrandName }}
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
        <UIcon
          name="i-lucide-chevron-left"
          :class="['sidebar-toggle__icon', collapsed ? 'sidebar-toggle__icon--rail' : '']"
        />
      </md-filled-icon-button>
    </div>

    <div class="sidebar-scroll flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden px-3 py-4">
      <nav :aria-label="t('nav.primaryNavigation')">
        <section v-for="group in resolvedGroups" :key="group.key" class="mb-5">
          <div
            :aria-hidden="collapsed ? 'true' : undefined"
            class="sidebar-group-title px-2 pb-2.5 text-xs font-bold uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]"
            :class="{ 'sidebar-group-title--rail': collapsed }"
          >
            {{ t(group.labelKey) }}
          </div>
          <template v-for="item in group.items" :key="item.key">
            <div v-if="hasChildren(item)" class="mb-1.5">
              <div class="flex items-center gap-1">
                <NuxtLink
                  :to="item.to"
                  :data-nav-key="item.key"
                  :aria-label="itemLabel(item)"
                  :data-active="isParentActive(item) ? 'true' : 'false'"
                  :class="[
                    'sidebar-row relative flex h-11 min-w-0 flex-1 items-center justify-center rounded-xl text-left text-[0.9375rem]',
                    collapsed ? 'gap-0 px-0' : 'gap-3 px-3',
                    isParentActive(item)
                      ? 'bg-[var(--md-sys-color-secondary-container)] font-semibold text-[var(--md-sys-color-on-secondary-container)]'
                      : 'text-[var(--md-sys-color-on-surface-variant)]'
                  ]"
                  @click="emit('navigate')"
                >
                  <md-ripple />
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
                      ? 'absolute right-2.5 top-2 size-2 rounded-full bg-[var(--md-sys-color-error)] ring-2 ring-[var(--md-sys-color-surface-container-low)]'
                      : 'grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[var(--md-sys-color-error)] px-1.5 text-[11px] font-bold leading-none text-[var(--md-sys-color-on-error)]'"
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
                    class="relative grid h-11 w-8 shrink-0 place-items-center rounded-xl text-[var(--md-sys-color-on-surface-variant)] transition-colors duration-150 hover:bg-[var(--md-sys-color-surface-container-high)]"
                    @click="toggleItem(item)"
                  >
                    <md-ripple />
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
                      'relative flex h-9 items-center gap-2 rounded-md px-3 text-sm text-[var(--md-sys-color-on-surface-variant)] transition-colors duration-150 hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-primary)]',
                      isChildActive(child) ? 'bg-[var(--md-sys-color-surface-container-high)] font-semibold text-[var(--md-sys-color-primary)]' : ''
                    ]"
                    @click="emit('navigate')"
                  >
                    <md-ripple />
                    <span class="min-w-0 flex-1 truncate">{{ childLabel(child) }}</span>
                    <span
                      v-if="badgeCount(child) > 0"
                      :data-nav-badge="child.key"
                      :aria-label="t('admin.nav.pendingCount', { count: badgeCount(child) })"
                      class="grid h-4.5 min-w-4.5 shrink-0 place-items-center rounded-full bg-[var(--md-sys-color-error-container)] px-1.5 text-[10px] font-bold leading-none text-[var(--md-sys-color-on-error-container)] tabular-nums"
                    >
                      {{ badgeLabel(badgeCount(child)) }}
                    </span>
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
              :data-active="isLeafActive(item) ? 'true' : 'false'"
              :class="[
                'sidebar-row relative mb-1.5 flex h-11 items-center justify-center rounded-xl text-[0.9375rem]',
                collapsed ? 'gap-0 px-0' : 'gap-3 px-3',
                isLeafActive(item)
                  ? 'bg-[var(--md-sys-color-secondary-container)] font-semibold text-[var(--md-sys-color-on-secondary-container)]'
                  : 'text-[var(--md-sys-color-on-surface-variant)]'
              ]"
              @click="emit('navigate')"
            >
              <md-ripple />
              <UIcon
                data-testid="sidebar-icon"
                :data-icon-variant="isLeafActive(item) ? 'filled' : 'linear'"
                :name="sidebarIcon(item, isLeafActive(item))"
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
                  ? 'absolute right-2.5 top-2 size-2 rounded-full bg-[var(--md-sys-color-error)] ring-2 ring-[var(--md-sys-color-surface-container-low)]'
                  : 'grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[var(--md-sys-color-error)] px-1.5 text-[11px] font-bold leading-none text-[var(--md-sys-color-on-error)]'"
              >
                {{ collapsed ? '' : badgeLabel(badgeCount(item)) }}
              </span>
            </NuxtLink>
          </template>
        </section>
      </nav>

      <div
        v-if="showSidebarFooterLinks"
        data-testid="sidebar-footer"
        :aria-label="t('footer.navigation')"
        class="mt-auto pt-2"
      >
        <NuxtLink
          data-testid="sidebar-docs"
          :to="documentationRoutes.index"
          :title="collapsed ? t('documentation.title') : undefined"
          :aria-label="t('documentation.title')"
          :class="[
            'sidebar-row relative flex items-center justify-center rounded-xl text-sm',
            collapsed ? 'h-10 gap-0 px-0' : 'h-9 gap-2.5 px-2.5',
            isDocumentationActive
              ? 'bg-[var(--md-sys-color-secondary-container)] font-semibold text-[var(--md-sys-color-on-secondary-container)]'
              : 'font-medium text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]'
          ]"
          @click="emit('navigate')"
        >
          <md-ripple />
          <UIcon name="i-lucide-book-open-text" :class="collapsed ? 'size-5 shrink-0' : 'size-4 shrink-0'" />
          <span
            :aria-hidden="collapsed ? 'true' : undefined"
            class="sidebar-label min-w-0 flex-1 truncate"
            :class="{ 'sidebar-label--rail': collapsed }"
          >{{ t('documentation.title') }}</span>
          <UIcon
            v-if="!collapsed"
            name="i-lucide-chevron-right"
            class="size-3.5 shrink-0 opacity-60"
          />
        </NuxtLink>
        <div
          v-if="!collapsed"
          data-testid="sidebar-legal-links"
          class="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 px-2.5 text-xs text-[var(--md-sys-color-on-surface-variant)]"
        >
          <template v-for="(link, index) in sidebarLegalLinks" :key="link.key">
            <span v-if="index > 0" aria-hidden="true" class="opacity-45">·</span>
            <NuxtLink
              :data-testid="`sidebar-${link.key}`"
              :to="link.to"
              :class="[
                'rounded py-0.5 transition-colors hover:text-[var(--md-sys-color-primary)]',
                route.path === link.to ? 'font-semibold text-[var(--md-sys-color-primary)]' : 'opacity-80 hover:opacity-100'
              ]"
              @click="emit('navigate')"
            >{{ t(link.labelKey) }}</NuxtLink>
          </template>
          <template v-if="contactEmail">
            <span aria-hidden="true" class="opacity-45">·</span>
            <a
              data-testid="sidebar-contact"
              :href="`mailto:${contactEmail}`"
              class="rounded py-0.5 opacity-80 transition-colors hover:text-[var(--md-sys-color-primary)] hover:opacity-100"
            >{{ t('footer.contact') }}</a>
          </template>
        </div>
      </div>
    </div>

    <UserMenu
      :collapsed="collapsed"
      :locale="locale as LocaleCode"
      :theme="theme"
      :mode="mode"
      @change-locale="changeLocale"
      @change-theme="changeTheme"
      @navigate="emit('navigate')"
    />
  </aside>
</template>

<style scoped>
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

.sidebar-scroll {
  scrollbar-gutter: stable;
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
