<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import { useSearchSuggestions } from '../../composables/content/useSearch'
import { fetchSuggestions } from '../../features/search/api/search'
import { fetchStorefrontSuggestions } from '../../features/commerce/api/storefront'
import { adminNavigationPages, navigationGroupsForAdmin } from '../../config/adminNavigation'
import { adminSettingsCatalog } from '../../config/adminSettingsCatalog'
import { systemSettingsSchema } from '../../config/systemSettingsSchema'
import { useAuthSession } from '../../composables/auth/useAuthSession'

const props = defineProps<{
  apiBase?: string
  /** 管理端模式：搜索的是后台页面与设置项，命中后跳到对应路由。 */
  admin?: boolean
}>()

const { t } = useI18n()
const { isAdministrator, sessionKey } = useAuthSession()
const route = useRoute()
const router = useRouter()
const config = useRuntimeConfig()
const apiBase = computed(() => props.apiBase ?? (config.public.apiBase as string | undefined))

/**
 * 商城语境：在 `/market` 下时，这个框搜的是商品而不是站内内容。
 *
 * <p>商城页因此不再自带搜索框——一个站两个搜索框，用户得先猜哪个搜的是什么。
 * 判据用路由前缀而不是让页面往上传状态：顶栏比页面先挂载，
 * 靠页面注册会在进商城的那一帧里短暂地搜错东西。</p>
 *
 * <p>比的是完整路径段而不是 `startsWith('/market')`：后者会把将来某个
 * `/marketing` 之类的页面一并算成商城，那时候顶栏会在一个毫不相干的页面上搜商品。</p>
 */
const mallMode = computed(() =>
  !props.admin && (route.path === '/market' || route.path.startsWith('/market/')))

const keyword = ref('')
const isOpen = ref(false)
const activeIndex = ref(-1)
const inputRef = ref<HTMLElement | null>(null)
const mobileInputRef = ref<HTMLElement | null>(null)
const mobileExpanded = ref(false)

const placeholder = computed(() => {
  if (props.admin) return t('topbar.adminSearchPlaceholder')
  return mallMode.value ? t('topbar.mallSearchPlaceholder') : t('topbar.searchPlaceholder')
})

/** 统一的下拉条目：内容模式只有 label（回车搜全站）；管理模式带 to 与真实图标（点击/回车跳路由）。 */
interface SearchEntry {
  id: string
  label: string
  to?: string
  icon?: string
  terms?: string[]
}

const settingsEntryByRoute = new Map(adminSettingsCatalog.map(entry => [entry.route, entry]))
const settingsSchemaByKey = new Map(systemSettingsSchema.map(section => [section.key, section]))

/**
 * 联想词的来源按语境分派。
 *
 * <p>分派放在 impl 里而不是建两个 composable：防抖与竞态序号只该有一份，
 * 两份各自计时的话，在商城与站内之间来回切时会互相覆盖对方的结果。</p>
 */
const { suggestions, run: runSuggestions, reset: resetSuggestions } = useSearchSuggestions({
  apiBase: apiBase.value,
  fetchSuggestionsImpl: (value, options) => (mallMode.value
    ? fetchStorefrontSuggestions(value, { apiBase: options?.apiBase, signal: options?.signal })
    : fetchSuggestions(value, options))
})

/**
 * 管理端全局入口：侧栏里当前账号进得去的页面（设置项也在其中），与侧栏同一份可见性。
 * 先匹配页面标题与标识；未命中标题时继续索引该设置页的具体字段名与说明，输入 SMTP、易支付、备案等也能直达。
 */
const adminEntries = computed<SearchEntry[]>(() => {
  if (!props.admin) return []

  const pages: SearchEntry[] = adminNavigationPages(navigationGroupsForAdmin(isAdministrator.value))
    .map((page) => {
      const settingEntry = settingsEntryByRoute.get(page.to)
      const schemaSection = settingEntry ? settingsSchemaByKey.get(settingEntry.configKey) : undefined
      const terms: string[] = []
      if (settingEntry) terms.push(settingEntry.id, t(settingEntry.descriptionKey))
      if (schemaSection) {
        for (const field of schemaSection.fields) {
          if (settingEntry?.fieldKeys && !settingEntry.fieldKeys.includes(field.key)) continue
          terms.push(field.key, t(`admin.system.fields.${schemaSection.key}.${field.key}`))
        }
      }
      return { id: page.key, label: t(page.labelKey), to: page.to, icon: page.icon, terms }
    })
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return pages

  const direct = pages.filter(entry => entry.label.toLowerCase().includes(kw) || entry.id.toLowerCase().includes(kw))
  if (direct.length > 0) return direct

  const fieldMatched = pages.filter(entry => entry.terms?.some(term => term.toLowerCase().includes(kw)))
  if (fieldMatched.length > 0) return fieldMatched

  if (isAdministrator.value && (t('admin.system.title').toLowerCase().includes(kw) || 'system settings'.includes(kw))) {
    return [{ id: 'admin-system-overview', label: t('admin.system.title'), to: '/admin/system', icon: 'i-lucide-settings' }]
  }
  return []
})

const contentEntries = computed<SearchEntry[]>(() => {
  const list = suggestions.value
  const trimmed = keyword.value.trim()
  const base = trimmed && !list.includes(trimmed) ? [trimmed, ...list] : list
  return base.map((label) => ({ id: label, label }))
})

const items = computed<SearchEntry[]>(() => (props.admin ? adminEntries.value : contentEntries.value))
const showAdminEmpty = computed(() => Boolean(props.admin && isOpen.value && keyword.value.trim() && items.value.length === 0))
const showPanel = computed(() => isOpen.value && items.value.length > 0)
const showMobileSuggestions = computed(() => mobileExpanded.value && items.value.length > 0)
const adminDropdownOpen = computed(() => Boolean(props.admin && (showPanel.value || showAdminEmpty.value)))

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

// 进出商城时语境变了，上一份联想词（商品名 / 内容名）已经不对路，先清掉再说
watch(mallMode, () => {
  resetSuggestions()
  activeIndex.value = -1
})

watch(() => sessionKey.value, () => {
  resetSuggestions()
  if (isOpen.value && keyword.value.trim() && !props.admin) runSuggestions(keyword.value)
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

function clearSearch(mobile = false) {
  keyword.value = ''
  activeIndex.value = -1
  if (closeTimer != null) {
    window.clearTimeout(closeTimer)
    closeTimer = null
  }
  ;(mobile ? mobileInputRef : inputRef).value?.focus()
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
  if (mallMode.value) {
    // 保留已选的分类与排序：在「挂件」类目下搜「小皮」，是想在这个类目里搜，
    // 不是想从头搜一遍全站商品。
    void router.push({ path: '/market', query: { ...route.query, keyword: value } })
  } else {
    void router.push({ path: '/search', query: { q: value } })
  }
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
  if (picked) onPick(picked)
  else submitContent()
}

function onKeydown(event: KeyboardEvent) {
  if (event.isComposing) return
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
  <div data-testid="topbar-search-wrap" :class="['relative hidden min-w-0 flex-1 sm:block', admin ? 'sm:max-w-xl' : 'sm:max-w-2xl']">
    <md-filled-text-field
      v-if="admin"
      ref="inputRef"
      data-testid="topbar-search"
      :class="['md-search-field w-full', adminDropdownOpen ? 'md-search-field--open' : '']"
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
      <md-icon-button
        v-if="keyword"
        slot="trailing-icon"
        data-testid="topbar-search-clear"
        type="button"
        :aria-label="t('topbar.clearSearch')"
        @mousedown.prevent
        @keydown.stop
        @click="clearSearch()"
      >
        <UIcon name="i-mdi-close" />
      </md-icon-button>
    </md-filled-text-field>
    <UIcon v-else name="i-lucide-search" class="pointer-events-none absolute left-3.5 top-1/2 z-10 size-4.5 -translate-y-1/2 text-[var(--md-sys-color-on-surface-variant)]" />
    <input
      v-if="!admin"
      ref="inputRef"
      v-model="keyword"
      data-testid="topbar-search"
      :maxlength="mallMode ? 100 : 200"
      type="search"
      autocomplete="off"
      :placeholder="placeholder"
      :class="[
        'topbar-search-input h-10 w-full border pl-11 pr-12 text-[0.9375rem] text-[var(--md-sys-color-on-surface)] outline-none transition-colors placeholder:text-[var(--md-sys-color-on-surface-variant)]',
        showPanel
          ? 'topbar-search-input--open rounded-t-[20px] rounded-b-none border-b-0 border-[var(--md-sys-color-outline-variant)]'
          : 'rounded-full border-transparent focus:border-[var(--md-sys-color-outline-variant)]'
      ]"
      @focus="openPanel"
      @input="openPanel"
      @keydown="onKeydown"
      @blur="onBlur"
    >
    <md-icon-button
      v-if="!admin && keyword"
      data-testid="topbar-search-clear"
      type="button"
      class="absolute right-1 top-1/2 z-10 -translate-y-1/2"
      :aria-label="t('topbar.clearSearch')"
      @mousedown.prevent
      @click="clearSearch()"
    >
      <UIcon name="i-mdi-close" />
    </md-icon-button>
    <md-list
      v-if="showPanel && admin"
      data-testid="topbar-search-suggestions"
      class="admin-search-results absolute left-0 right-0 top-full z-40 max-h-80 overflow-y-auto rounded-b-[20px] rounded-t-none border-t border-[color:color-mix(in_srgb,var(--md-sys-color-outline-variant)_55%,transparent)]"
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
        <UIcon slot="start" :name="item.icon ?? 'i-lucide-settings'" />
        <span slot="headline">{{ item.label }}</span>
      </md-list-item>
    </md-list>
    <div
      v-else-if="showAdminEmpty"
      data-testid="topbar-search-empty"
      class="admin-search-results absolute left-0 right-0 top-full z-40 rounded-b-[20px] rounded-t-none border-t border-[color:color-mix(in_srgb,var(--md-sys-color-outline-variant)_55%,transparent)] bg-[var(--md-sys-color-surface-container-high)] px-4 py-3 text-sm text-[var(--md-sys-color-on-surface-variant)]"
    >
      {{ t('topbar.adminSearchEmpty') }}
    </div>
    <div
      v-else-if="showPanel"
      data-testid="topbar-search-dock"
      class="absolute left-0 right-0 top-full z-40 overflow-hidden rounded-b-[20px] border border-t-0 border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] shadow-[0_14px_28px_-8px_rgb(0_0_0/0.16)] dark:bg-[var(--md-sys-color-surface-container-high)] dark:shadow-[0_16px_32px_-8px_rgb(0_0_0/0.5)]"
    >
      <div aria-hidden="true" class="mx-3.5 border-t border-[color:color-mix(in_srgb,var(--md-sys-color-outline-variant)_55%,transparent)]" />
      <ul
        data-testid="topbar-search-suggestions"
        role="listbox"
        class="topbar-search-list max-h-80 overflow-y-auto py-1.5"
      >
        <li
          v-for="(item, index) in items"
          :key="item.id"
          :data-testid="`topbar-search-suggestion-${index}`"
          :class="[
            'mx-1.5 flex h-10 cursor-pointer items-center gap-[13px] rounded-xl pl-[7px] pr-3 text-[0.9375rem] transition-colors',
            index === activeIndex
              ? 'bg-blue-50 text-blue-600 dark:bg-[var(--md-sys-color-secondary-container)] dark:text-[var(--md-sys-color-on-secondary-container)]'
              : 'text-[var(--md-sys-color-on-surface)] hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-[var(--md-sys-color-surface-container-highest)] dark:hover:text-[var(--md-sys-color-on-surface)]'
          ]"
          @mouseenter="activeIndex = index"
          @mousedown.prevent="onPick(item)"
        >
          <UIcon name="i-lucide-search" class="size-4.5 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
          <span class="truncate">{{ item.label }}</span>
        </li>
      </ul>
    </div>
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
            <md-filled-text-field
              v-if="admin"
              ref="mobileInputRef"
              data-testid="topbar-search-mobile"
              class="md-search-field w-full"
              type="search"
              autocomplete="off"
              :placeholder="placeholder"
              :value="keyword"
              @input="keyword = ($event.target as EventTarget & { value?: string }).value ?? ''"
              @keydown="onKeydown"
            >
              <UIcon slot="leading-icon" name="i-lucide-search" />
              <md-icon-button
                v-if="keyword"
                slot="trailing-icon"
                data-testid="topbar-search-mobile-clear"
                type="button"
                :aria-label="t('topbar.clearSearch')"
                @mousedown.prevent
                @keydown.stop
                @click="clearSearch(true)"
              >
                <UIcon name="i-mdi-close" />
              </md-icon-button>
            </md-filled-text-field>
            <UIcon v-else name="i-lucide-search" class="absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-slate-400" />
            <input
              v-if="!admin"
              ref="mobileInputRef"
              v-model="keyword"
              data-testid="topbar-search-mobile"
              :maxlength="mallMode ? 100 : 200"
              type="search"
              autocomplete="off"
              :placeholder="placeholder"
              class="topbar-search-input h-10 w-full rounded-full bg-[var(--md-sys-color-surface-container-high)] pl-11 pr-12 text-[0.9375rem] text-[var(--md-sys-color-on-surface)] outline-none ring-blue-500/20 transition-colors placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:bg-[var(--md-sys-color-surface-container-lowest)] focus:ring-4 dark:focus:bg-[var(--md-sys-color-surface-container-highest)]"
              @keydown="onKeydown"
            >
            <md-icon-button
              v-if="!admin && keyword"
              data-testid="topbar-search-mobile-clear"
              type="button"
              class="absolute right-1 top-1/2 -translate-y-1/2"
              :aria-label="t('topbar.clearSearch')"
              @mousedown.prevent
              @click="clearSearch(true)"
            >
              <UIcon name="i-mdi-close" />
            </md-icon-button>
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
            <UIcon :name="admin ? (item.icon ?? 'i-lucide-settings') : 'i-lucide-search'" class="size-4 shrink-0 text-slate-400" />
            <span class="truncate">{{ item.label }}</span>
          </li>
        </ul>
        <p
          v-else-if="admin && keyword.trim()"
          data-testid="topbar-search-mobile-empty"
          class="px-4 py-6 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ t('topbar.adminSearchEmpty') }}
        </p>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* Material text fields already suppress this control inside their shadow root. */
.topbar-search-input {
  background-color: var(--md-sys-color-surface-container-high);
}

.topbar-search-input:focus {
  background-color: var(--ef-search-focus-bg);
}

.topbar-search-input--open,
.topbar-search-input--open:focus {
  background-color: var(--ef-search-open-bg);
}

.topbar-search-input::-webkit-search-cancel-button {
  display: none;
}

.topbar-search-input:focus-visible {
  outline: none;
}

.topbar-search-list::-webkit-scrollbar-track {
  margin-block: 6px 12px;
}

.admin-search-results {
  --md-list-container-color: var(--md-sys-color-surface-container-high);
  box-shadow: 0 14px 28px -8px rgb(0 0 0 / 0.24);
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
