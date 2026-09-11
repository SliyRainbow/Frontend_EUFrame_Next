<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n, useRouter, useRuntimeConfig } from '#imports'
import { useSearchSuggestions } from '../../composables/content/useSearch'
import { adminNavigationGroups } from '../../config/admin-navigation'
import { adminSettingsCatalog } from '../../config/admin-settings-catalog'

const props = defineProps<{
  apiBase?: string
  /** 管理端模式：搜索的是管理端设置项，命中后跳到对应 /admin/system/<section>。 */
  admin?: boolean
}>()

const { t } = useI18n()
const router = useRouter()
const config = useRuntimeConfig()
const apiBase = computed(() => props.apiBase ?? (config.public.apiBase as string | undefined))

const keyword = ref('')
const isOpen = ref(false)
const activeIndex = ref(-1)
const inputRef = ref<HTMLElement | null>(null)
const mobileInputRef = ref<HTMLElement | null>(null)
const mobileExpanded = ref(false)

const placeholder = computed(() =>
  props.admin ? t('topbar.adminSearchPlaceholder') : t('topbar.searchPlaceholder')
)

/** 统一的下拉条目：内容模式只有 label（回车搜全站）；管理模式带 to（点击/回车跳路由）。 */
interface SearchEntry {
  id: string
  label: string
  to?: string
}

const { suggestions, run: runSuggestions, reset: resetSuggestions } = useSearchSuggestions({
  apiBase: apiBase.value
})

/** 管理端全局入口：导航提供核心页面，设置目录始终由 catalog 完整提供。 */
const adminEntries = computed<SearchEntry[]>(() => {
  if (!props.admin) return []

  const settingsRoutes = new Set(adminSettingsCatalog.map((entry) => entry.route))
  const corePages = adminNavigationGroups.flatMap((group) => group.items)
    .filter((item) => !settingsRoutes.has(item.to))
    .map((item) => ({ id: item.key, label: t(item.labelKey), to: item.to }))
  const settings = adminSettingsCatalog.map((entry) => ({
    id: `admin-setting-${entry.id}`,
    label: t(entry.labelKey),
    to: entry.route
  }))

  const deduped = Array.from(
    new Map([...corePages, ...settings].map((entry) => [entry.to, entry])).values()
  )
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return deduped
  return deduped.filter((entry) => entry.label.toLowerCase().includes(kw) || entry.id.toLowerCase().includes(kw))
})

const contentEntries = computed<SearchEntry[]>(() => {
  const list = suggestions.value
  const trimmed = keyword.value.trim()
  const base = trimmed && !list.includes(trimmed) ? [trimmed, ...list] : list
  return base.map((label) => ({ id: label, label }))
})

const items = computed<SearchEntry[]>(() => (props.admin ? adminEntries.value : contentEntries.value))

const showPanel = computed(() => isOpen.value && items.value.length > 0)
const showMobileSuggestions = computed(() => mobileExpanded.value && items.value.length > 0)

watch(keyword, (value) => {
  activeIndex.value = -1
  // 管理端纯本地过滤设置项，不打后端联想接口。
  if (props.admin) return
  if (!value.trim()) {
    resetSuggestions()
    return
  }
  runSuggestions(value)
})

function openPanel() {
  // 管理端聚焦即展示全部设置项；内容端需有关键词或已有联想结果才展开。
  if (props.admin || keyword.value.trim() || suggestions.value.length > 0) {
    isOpen.value = true
  }
}

function closePanel() {
  isOpen.value = false
  activeIndex.value = -1
}

async function openMobile() {
  mobileExpanded.value = true
  await nextTick()
  mobileInputRef.value?.focus()
}

function closeMobile() {
  mobileExpanded.value = false
}

function closeAll() {
  closePanel()
  closeMobile()
  inputRef.value?.blur()
  mobileInputRef.value?.blur()
}

function go(entry: SearchEntry) {
  void router.push(entry.to as string)
  keyword.value = ''
  closeAll()
}

function submitContent(target?: string) {
  const value = (target ?? keyword.value).trim()
  if (!value) return
  void router.push({ path: '/search', query: { q: value } })
  closeAll()
}

function moveActive(delta: number) {
  if (items.value.length === 0) return
  isOpen.value = true
  const next = activeIndex.value + delta
  if (next < 0) {
    activeIndex.value = items.value.length - 1
  } else if (next >= items.value.length) {
    activeIndex.value = 0
  } else {
    activeIndex.value = next
  }
}

function onEnter() {
  const picked = items.value[activeIndex.value]
  if (props.admin) {
    // 管理端：选中项优先，否则取首个匹配；无匹配则不动作。
    const target = picked ?? items.value[0]
    if (target?.to) go(target)
    return
  }
  submitContent(picked?.label)
}

function onKeydown(event: KeyboardEvent) {
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      moveActive(1)
      break
    case 'ArrowUp':
      event.preventDefault()
      moveActive(-1)
      break
    case 'Enter':
      onEnter()
      break
    case 'Escape':
      closePanel()
      closeMobile()
      break
  }
}

function onPick(entry: SearchEntry) {
  if (props.admin && entry.to) {
    go(entry)
    return
  }
  keyword.value = entry.label
  submitContent(entry.label)
}

function onBlur() {
  // 延迟关闭，给点击建议项留出处理时间。保存 timer id 让 unmount 时能清理。
  if (closeTimer != null) window.clearTimeout(closeTimer)
  closeTimer = window.setTimeout(() => {
    closePanel()
    closeTimer = null
  }, 120)
}

let closeTimer: number | null = null

onBeforeUnmount(() => {
  if (closeTimer != null) {
    window.clearTimeout(closeTimer)
    closeTimer = null
  }
  resetSuggestions()
})

defineExpose({ open: openMobile, close: closeMobile })
</script>

<!-- Material Web components expose native named icon slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div data-testid="topbar-search-wrap" :class="['relative hidden min-w-0 flex-1 sm:block', admin ? 'sm:max-w-5xl' : 'sm:max-w-2xl']">
    <md-filled-text-field
      v-if="admin"
      ref="inputRef"
      data-testid="topbar-search"
      class="md-search-field w-full"
      type="search"
      autocomplete="off"
      :placeholder="placeholder"
      :value="keyword"
      @focus="openPanel"
      @input="keyword = ($event.target as EventTarget & { value?: string }).value ?? ''; openPanel()"
      @keydown="onKeydown"
      @blur="onBlur"
    >
      <UIcon slot="leading-icon" name="i-lucide-search" />
    </md-filled-text-field>
    <UIcon v-else name="i-lucide-search" class="absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-slate-400" />
    <input
      v-if="!admin"
      ref="inputRef"
      v-model="keyword"
      data-testid="topbar-search"
      type="search"
      autocomplete="off"
      :placeholder="placeholder"
      class="h-10 w-full rounded-xl bg-slate-100 pl-11 pr-4 text-[0.9375rem] outline-none ring-blue-500/20 placeholder:text-slate-400 focus:ring-4 dark:bg-slate-800 dark:text-slate-100"
      @focus="openPanel"
      @input="openPanel"
      @keydown="onKeydown"
      @blur="onBlur"
    >
    <md-list
      v-if="showPanel && admin"
      data-testid="topbar-search-suggestions"
      class="admin-search-results absolute left-0 right-0 top-12 z-40 max-h-80 overflow-y-auto rounded-[var(--md-sys-shape-large)]"
    >
      <md-list-item
        v-for="(item, index) in items"
        :key="item.id"
        type="button"
        :data-testid="`topbar-search-suggestion-${index}`"
        :class="{ 'admin-search-item--active': index === activeIndex }"
        @mouseenter="activeIndex = index"
        @mousedown.prevent="onPick(item)"
      >
        <UIcon slot="start" name="i-lucide-settings" />
        <span slot="headline">{{ item.label }}</span>
      </md-list-item>
    </md-list>
    <ul
      v-else-if="showPanel"
      data-testid="topbar-search-suggestions"
      class="absolute left-0 right-0 top-12 z-40 max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 dark:border-slate-800 dark:bg-slate-900"
    >
      <li v-for="(item, index) in items" :key="item.id" :data-testid="`topbar-search-suggestion-${index}`" :class="['flex h-10 cursor-pointer items-center gap-2 px-3 text-[0.9375rem]', index === activeIndex ? 'bg-blue-50 text-blue-600 dark:bg-slate-800 dark:text-blue-300' : 'text-slate-600 hover:bg-blue-50 hover:text-blue-600 dark:text-slate-300 dark:hover:bg-slate-800']" @mouseenter="activeIndex = index" @mousedown.prevent="onPick(item)">
        <UIcon name="i-lucide-search" class="size-4 shrink-0 text-slate-400" /><span class="truncate">{{ item.label }}</span>
      </li>
    </ul>
  </div>

  <Teleport to="body">
    <Transition name="md-search-expand">
      <div
        v-if="mobileExpanded"
        data-testid="topbar-search-mobile-panel"
        class="md-search-overlay fixed inset-0 z-[60] flex flex-col bg-white text-slate-900 sm:hidden dark:bg-slate-900 dark:text-slate-100"
        role="dialog"
        :aria-label="t('topbar.searchPlaceholder')"
      >
        <div class="flex h-16 shrink-0 items-center gap-2 border-b border-slate-200 px-3 dark:border-slate-800">
          <md-icon-button
            data-testid="topbar-search-mobile-close"
            type="button"
            class="shrink-0"
            :aria-label="t('common.menu')"
            @click="closeMobile"
          >
            <UIcon name="i-lucide-arrow-left" />
          </md-icon-button>
          <div class="relative flex-1">
            <md-filled-text-field v-if="admin" ref="mobileInputRef" data-testid="topbar-search-mobile" class="md-search-field w-full" type="search" autocomplete="off" :placeholder="placeholder" :value="keyword" @input="keyword = ($event.target as EventTarget & { value?: string }).value ?? ''" @keydown="onKeydown"><UIcon slot="leading-icon" name="i-lucide-search" /></md-filled-text-field>
            <UIcon v-else name="i-lucide-search" class="absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-slate-400" />
            <input
              v-if="!admin"
              ref="mobileInputRef"
              v-model="keyword"
              data-testid="topbar-search-mobile"
              type="search"
              autocomplete="off"
              :placeholder="placeholder"
              class="h-10 w-full rounded-xl bg-slate-100 pl-11 pr-4 text-[0.9375rem] outline-none ring-blue-500/20 placeholder:text-slate-400 focus:ring-4 dark:bg-slate-800 dark:text-slate-100"
              @keydown="onKeydown"
            >
          </div>
        </div>

        <ul
          v-if="showMobileSuggestions"
          data-testid="topbar-search-mobile-suggestions"
          class="flex-1 overflow-y-auto px-2 py-2"
        >
          <li
            v-for="(item, index) in items"
            :key="item.id"
            :data-testid="`topbar-search-mobile-suggestion-${index}`"
            class="flex h-12 cursor-pointer items-center gap-3 rounded-xl px-3 text-[0.9375rem] text-slate-600 hover:bg-blue-50 hover:text-blue-600 dark:text-slate-300 dark:hover:bg-slate-800"
            @mousedown.prevent="onPick(item)"
          >
            <UIcon :name="admin ? 'i-lucide-settings' : 'i-lucide-search'" class="size-4 shrink-0 text-slate-400" />
            <span class="truncate">{{ item.label }}</span>
          </li>
        </ul>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.admin-search-results {
  --md-list-container-color: var(--md-sys-color-surface-container-high);
  box-shadow: 0 2px 6px 2px rgb(0 0 0 / 0.15), 0 1px 2px rgb(0 0 0 / 0.3);
}

.admin-search-item--active { background: var(--md-sys-color-secondary-container); }
</style>

<style scoped>
/* MD3-style container expand: clip-path circle reveal from the trigger icon
   (top-right of the topbar, ~3rem from the right edge, ~2rem from the top). */
.md-search-expand-enter-active {
  transition:
    clip-path 320ms cubic-bezier(0.2, 0, 0, 1),
    opacity 240ms ease-out;
}

.md-search-expand-leave-active {
  transition:
    clip-path 240ms cubic-bezier(0.4, 0, 0.2, 1),
    opacity 160ms ease-in;
}

.md-search-expand-enter-from,
.md-search-expand-leave-to {
  opacity: 0;
  clip-path: circle(0% at calc(100% - 3rem) 2rem);
}

.md-search-expand-enter-to,
.md-search-expand-leave-from {
  opacity: 1;
  clip-path: circle(150% at calc(100% - 3rem) 2rem);
}

@media (prefers-reduced-motion: reduce) {
  .md-search-expand-enter-active,
  .md-search-expand-leave-active {
    transition: opacity 120ms ease;
  }

  .md-search-expand-enter-from,
  .md-search-expand-leave-to {
    clip-path: none;
  }
}
</style>
