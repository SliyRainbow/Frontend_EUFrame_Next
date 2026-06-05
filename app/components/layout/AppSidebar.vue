<script setup lang="ts">
import { computed } from 'vue'
import { useColorMode, useI18n } from '#imports'
import { navigationGroups as defaultGroups } from '../../config/navigation'
import type { LocaleCode, NavigationGroup, ThemeMode } from '../../types/layout'
import UserMenu from './UserMenu.vue'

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

const resolvedGroups = computed(() => props.groups ?? defaultGroups)
const brandLabelKey = computed(() => props.brandLabelKey ?? 'app.name')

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
    class="flex min-h-screen flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
  >
    <div
      data-testid="sidebar-brand"
      :class="[
        'flex h-16 items-center border-b border-slate-100 dark:border-slate-800',
        collapsed ? 'justify-center gap-1 px-2' : 'gap-3 px-4'
      ]"
    >
      <div
        data-testid="sidebar-logo"
        :class="[
          'grid place-items-center bg-blue-600 font-black text-white',
          collapsed ? 'size-8 rounded-lg text-sm' : 'size-9 rounded-xl text-base'
        ]"
      >
        E
      </div>
      <div v-if="!collapsed" data-testid="sidebar-brand-name" class="min-w-0 flex-1 truncate text-lg font-extrabold text-blue-600">
        {{ t(brandLabelKey) }}
      </div>
      <button
        data-testid="sidebar-toggle"
        type="button"
        :class="[
          'grid place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800',
          collapsed ? 'ml-0 size-7' : 'ml-auto size-8'
        ]"
        :aria-label="collapsed ? 'Expand sidebar' : 'Collapse sidebar'"
        @click="emit('toggleCollapse')"
      >
        <UIcon :name="collapsed ? 'i-lucide-chevron-right' : 'i-lucide-chevron-left'" class="size-4" />
      </button>
    </div>

    <nav class="flex-1 overflow-y-auto px-3 py-4">
      <section v-for="group in resolvedGroups" :key="group.key" class="mb-5">
        <div v-if="!collapsed" class="px-2 pb-2.5 text-xs font-bold uppercase tracking-wide text-slate-400">
          {{ t(group.labelKey) }}
        </div>
        <NuxtLink
          v-for="item in group.items"
          :key="item.key"
          :to="item.to"
          :data-nav-key="item.key"
          :aria-label="t(item.labelKey)"
          :class="[
            'mb-1.5 flex h-11 items-center rounded-xl text-[0.9375rem] text-slate-600 hover:bg-blue-50 hover:text-blue-600 dark:text-slate-300 dark:hover:bg-slate-800',
            collapsed ? 'justify-center px-0' : 'gap-3 px-3'
          ]"
          active-class="bg-blue-600 text-white hover:bg-blue-600 hover:text-white dark:bg-blue-600 dark:text-white"
        >
          <UIcon data-testid="sidebar-icon" :name="item.icon" class="size-5 shrink-0" />
          <span v-if="!collapsed" class="truncate">{{ t(item.labelKey) }}</span>
        </NuxtLink>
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
