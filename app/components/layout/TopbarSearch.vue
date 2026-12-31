<script setup lang="ts">
/**
 * 顶栏搜索组件：在前台与周边商城语境下提供即时搜索联想下拉与移动端全屏展开层。
 */
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import { useSearchSuggestions, useSearchTrending } from '../../composables/search/useSearch'
import { useSearchHistory } from '../../composables/search/useSearchHistory'
import { fetchSuggestions } from '../../features/discovery/api/search'
import { fetchStorefrontSuggestions } from '../../features/commerce/api/storefront'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useCombobox } from '../../composables/ui/useCombobox'
import { useDialogFocusTrap } from '../../composables/ui/useDialogFocusTrap'

const props = defineProps<{
  apiBase?: string
}>()

const { t } = useI18n()
const { sessionKey } = useAuthSession()
const route = useRoute()
const router = useRouter()
const config = useRuntimeConfig()
const apiBase = computed(() => props.apiBase ?? (config.public.apiBase as string | undefined))

/**
 * 商城语境：在 `/market` 下时，搜索框检索商品而非站内内容。
 */
const mallMode = computed(() =>
  route.path === '/market' || route.path.startsWith('/market/'))

const keyword = ref('')
const isOpen = ref(false)
const desktopWrapRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
const mobilePanelRef = ref<HTMLElement | null>(null)
const mobileInputRef = ref<HTMLInputElement | null>(null)
const mobileExpanded = ref(false)

const placeholder = computed(() =>
  mallMode.value ? t('topbar.mallSearchPlaceholder') : t('topbar.searchPlaceholder')
)

interface SearchEntry {
  id: string
  label: string
}

const { suggestions, run: runSuggestions, reset: resetSuggestions } = useSearchSuggestions({
  apiBase: apiBase.value,
  fetchSuggestionsImpl: (value, options) => (mallMode.value
    ? fetchStorefrontSuggestions(value, { apiBase: options?.apiBase, signal: options?.signal })
    : fetchSuggestions(value, options))
})

const searchHistory = useSearchHistory(computed(() => (mallMode.value ? 'mall' : 'content')))
const trending = useSearchTrending({ apiBase: apiBase.value })
let trendingRequested = false

function ensureTrendingLoaded() {
  if (mallMode.value || trendingRequested) return
  trendingRequested = true
  void trending.load()
}

const isEmptyKeyword = computed(() => !keyword.value.trim())
const recentItems = computed(() => searchHistory.items.value)
const trendingTerms = computed(() => (mallMode.value ? [] : trending.terms.value))
const hasDiscoveryContent = computed(() => recentItems.value.length > 0 || trendingTerms.value.length > 0)

const items = computed<SearchEntry[]>(() => {
  const list = suggestions.value
  const trimmed = keyword.value.trim()
  const base = trimmed && !list.includes(trimmed) ? [trimmed, ...list] : list
  return base.map(label => ({ id: label, label }))
})

const showPanel = computed(() =>
  isOpen.value && (isEmptyKeyword.value ? hasDiscoveryContent.value : items.value.length > 0)
)
const showDesktopSuggestions = computed(() => showPanel.value && !isEmptyKeyword.value)
const showMobileSuggestions = computed(() => mobileExpanded.value && !isEmptyKeyword.value && items.value.length > 0)
const showMobileDiscovery = computed(() => mobileExpanded.value && isEmptyKeyword.value && hasDiscoveryContent.value)
const showMobilePanel = computed(() => showMobileSuggestions.value || showMobileDiscovery.value)

const discoveryIdToken = useId().replace(/[^a-zA-Z0-9_-]/g, '')
const desktopDiscoveryId = discoveryIdToken
  ? `topbar-search-desktop-discovery-${discoveryIdToken}`
  : 'topbar-search-desktop-discovery'
const mobileDiscoveryId = discoveryIdToken
  ? `topbar-search-mobile-discovery-${discoveryIdToken}`
  : 'topbar-search-mobile-discovery'

const desktopCombobox = useCombobox({
  isOpen: showPanel,
  itemCount: () => (showDesktopSuggestions.value ? items.value.length : 0),
  idPrefix: 'topbar-search-desktop',
  controlsId: () => (showDesktopSuggestions.value ? undefined : desktopDiscoveryId)
})

const mobileCombobox = useCombobox({
  isOpen: showMobilePanel,
  itemCount: () => (showMobileSuggestions.value ? items.value.length : 0),
  idPrefix: 'topbar-search-mobile',
  controlsId: () => (showMobileSuggestions.value ? undefined : mobileDiscoveryId)
})

const desktopActiveIndex = desktopCombobox.activeIndex
const desktopInputAttrs = desktopCombobox.inputAttrs
const desktopListboxAttrs = desktopCombobox.listboxAttrs
const desktopOptionAttrs = desktopCombobox.optionAttrs

const mobileActiveIndex = mobileCombobox.activeIndex
const mobileInputAttrs = mobileCombobox.inputAttrs
const mobileListboxAttrs = mobileCombobox.listboxAttrs
const mobileOptionAttrs = mobileCombobox.optionAttrs

function resetAllActive() {
  desktopCombobox.resetActive()
  mobileCombobox.resetActive()
}

watch(keyword, (value) => {
  resetAllActive()
  if (!value.trim()) {
    resetSuggestions()
    if (isOpen.value || mobileExpanded.value) ensureTrendingLoaded()
    return
  }
  runSuggestions(value)
})

watch(mallMode, (inMall) => {
  resetSuggestions()
  resetAllActive()
  if (!inMall && (isOpen.value || mobileExpanded.value) && isEmptyKeyword.value) {
    ensureTrendingLoaded()
  }
})

watch(() => sessionKey.value, () => {
  resetSuggestions()
  trendingRequested = false
  trending.reset()
  if (isOpen.value && keyword.value.trim()) runSuggestions(keyword.value)
  else if ((isOpen.value || mobileExpanded.value) && isEmptyKeyword.value) ensureTrendingLoaded()
})

let suppressNextFocusOpen = false

function openPanel() {
  if (suppressNextFocusOpen) {
    suppressNextFocusOpen = false
    return
  }
  isOpen.value = true
  if (isEmptyKeyword.value) {
    ensureTrendingLoaded()
  }
}

function closePanel() {
  isOpen.value = false
  desktopCombobox.resetActive()
}

function clearSearch(mobile = false) {
  keyword.value = ''
  resetAllActive()
  ;(mobile ? mobileInputRef : inputRef).value?.focus()
}

async function openOverlay() {
  mobileExpanded.value = true
  if (isEmptyKeyword.value) {
    ensureTrendingLoaded()
  }
  await nextTick()
  mobileInputRef.value?.focus()
}

function closeOverlay() {
  mobileExpanded.value = false
  mobileCombobox.resetActive()
}

const { handleKeydown: handleMobileOverlayKeydown } = useDialogFocusTrap({
  open: mobileExpanded,
  container: mobilePanelRef,
  initialFocus: mobileInputRef,
  trapTab: true,
  onClose: closeOverlay
})

function closeAll() {
  closePanel()
  mobileExpanded.value = false
  inputRef.value?.blur()
  mobileInputRef.value?.blur()
}

function submitContent(target?: string) {
  const value = (target ?? keyword.value).trim()
  if (!value) return
  searchHistory.add(value)
  if (mallMode.value) {
    void router.push({ path: '/market', query: { ...route.query, keyword: value } })
  } else {
    void router.push({ path: '/search', query: { q: value } })
  }
  closeAll()
}

function onPickTerm(term: string) {
  keyword.value = term
  submitContent(term)
}

function onPick(entry: SearchEntry) {
  keyword.value = entry.label
  submitContent(entry.label)
}

function onEnter(activeIdx: number) {
  const picked = items.value[activeIdx]
  if (picked) onPick(picked)
  else submitContent()
}

function onDesktopKeydown(event: KeyboardEvent) {
  if (event.isComposing) return
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      if (items.value.length > 0) {
        isOpen.value = true
        desktopCombobox.moveActive(1)
      }
      break
    case 'ArrowUp':
      event.preventDefault()
      if (items.value.length > 0) {
        isOpen.value = true
        desktopCombobox.moveActive(-1)
      }
      break
    case 'Enter':
      onEnter(desktopActiveIndex.value)
      break
  }
}

function onMobileKeydown(event: KeyboardEvent) {
  if (event.isComposing) return
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      if (items.value.length > 0) {
        mobileCombobox.moveActive(1)
      }
      break
    case 'ArrowUp':
      event.preventDefault()
      if (items.value.length > 0) {
        mobileCombobox.moveActive(-1)
      }
      break
    case 'Enter':
      onEnter(mobileActiveIndex.value)
      break
    case 'Escape':
      mobileCombobox.resetActive()
      break
  }
}

function onDesktopFocusOut(event: FocusEvent) {
  const nextTarget = event.relatedTarget as Node | null
  if (nextTarget && desktopWrapRef.value?.contains(nextTarget)) {
    return
  }
  closePanel()
}

function onDesktopEscape(event: KeyboardEvent) {
  if (event.isComposing || !isOpen.value) return
  event.preventDefault()
  const needsFocusReturn = document.activeElement !== inputRef.value
  closePanel()
  if (needsFocusReturn && inputRef.value) {
    suppressNextFocusOpen = true
    inputRef.value.focus()
    suppressNextFocusOpen = false
  }
}

onBeforeUnmount(() => {
  resetSuggestions()
})

defineExpose({ open: openOverlay, close: closeOverlay })
</script>

<template>
  <div
    ref="desktopWrapRef"
    data-testid="topbar-search-wrap"
    class="relative hidden min-w-0 flex-1 sm:block sm:max-w-2xl"
    @focusout="onDesktopFocusOut"
    @keydown.escape="onDesktopEscape"
  >
      <UIcon name="i-lucide-search" aria-hidden="true" class="pointer-events-none absolute left-3.5 top-1/2 z-10 size-4.5 -translate-y-1/2 text-[var(--md-sys-color-on-surface-variant)]" />
      <input
        ref="inputRef"
        v-model="keyword"
        v-bind="desktopInputAttrs"
        data-testid="topbar-search"
        :maxlength="mallMode ? 100 : 200"
        type="search"
        autocomplete="off"
        :aria-label="placeholder"
        :placeholder="placeholder"
        :class="[
          'topbar-search-input ui-focus-ring h-10 w-full border pl-11 pr-12 text-[0.9375rem] text-[var(--md-sys-color-on-surface)] transition-colors placeholder:text-[var(--md-sys-color-on-surface-variant)]',
          showPanel
            ? 'topbar-search-input--open rounded-t-[20px] rounded-b-none border-b-0 border-[var(--md-sys-color-outline-variant)]'
            : 'rounded-full border-transparent focus:border-[var(--md-sys-color-outline-variant)]'
        ]"
        @focus="openPanel"
        @input="openPanel"
        @keydown="onDesktopKeydown"
      >
      <md-icon-button
        v-if="keyword"
        data-testid="topbar-search-clear"
        type="button"
        class="absolute right-1 top-1/2 z-10 -translate-y-1/2"
        :aria-label="t('topbar.clearSearch')"
        @mousedown.prevent
        @click="clearSearch()"
      >
        <UIcon name="i-mdi-close" />
      </md-icon-button>
      <div
        v-if="showPanel"
        data-testid="topbar-search-dock"
        class="absolute left-0 right-0 top-full z-40 overflow-hidden rounded-b-[20px] border border-t-0 border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] shadow-[0_14px_28px_-8px_rgb(0_0_0/0.16)] dark:bg-[var(--md-sys-color-surface-container-high)] dark:shadow-[0_16px_32px_-8px_rgb(0_0_0/0.5)]"
      >
        <div aria-hidden="true" class="mx-3.5 border-t border-[color:color-mix(in_srgb,var(--md-sys-color-outline-variant)_55%,transparent)]" />
        <ul
          v-if="!isEmptyKeyword"
          v-bind="desktopListboxAttrs"
          data-testid="topbar-search-suggestions"
          class="topbar-search-list max-h-80 overflow-y-auto py-1.5"
        >
          <li
            v-for="(item, index) in items"
            :key="item.id"
            v-bind="desktopOptionAttrs(index)"
            :data-testid="`topbar-search-suggestion-${index}`"
            :class="[
              'mx-1.5 flex h-10 cursor-pointer items-center gap-[13px] rounded-xl pl-[7px] pr-3 text-[0.9375rem] transition-colors',
              index === desktopActiveIndex
                ? 'bg-blue-50 text-blue-600 dark:bg-[var(--md-sys-color-secondary-container)] dark:text-[var(--md-sys-color-on-secondary-container)]'
                : 'text-[var(--md-sys-color-on-surface)] hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-[var(--md-sys-color-surface-container-highest)] dark:hover:text-[var(--md-sys-color-on-surface)]'
            ]"
            @mouseenter="desktopCombobox.setActiveIndex(index)"
            @mousedown.prevent="onPick(item)"
          >
            <UIcon name="i-lucide-search" class="size-4.5 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
            <span class="truncate">{{ item.label }}</span>
          </li>
        </ul>
        <div
          v-else
          :id="desktopDiscoveryId"
          data-testid="topbar-search-discovery"
          class="max-h-96 space-y-3.5 overflow-y-auto px-3.5 py-3"
        >
          <div v-if="recentItems.length > 0" data-testid="topbar-search-recent" class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                <UIcon name="i-lucide-history" class="size-3.5" />
                <span>{{ t('search.recentTitle') }}</span>
              </span>
              <button
                type="button"
                data-testid="topbar-search-history-clear"
                class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] transition hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]"
                @mousedown.prevent
                @click="searchHistory.clear()"
              >
                <UIcon name="i-lucide-trash-2" class="size-3" />
                <span>{{ t('search.clearHistory') }}</span>
              </button>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <span
                v-for="term in recentItems"
                :key="term"
                class="inline-flex max-w-full items-center rounded-full bg-[var(--md-sys-color-surface-container-high)] text-xs text-[var(--md-sys-color-on-surface)] transition hover:bg-[var(--md-sys-color-secondary-container)] hover:text-[var(--md-sys-color-on-secondary-container)]"
              >
                <button
                  type="button"
                  data-testid="topbar-search-recent-item"
                  class="max-w-44 truncate py-1 pl-3 pr-1.5 text-left font-medium"
                  @mousedown.prevent
                  @click="onPickTerm(term)"
                >
                  {{ term }}
                </button>
                <button
                  type="button"
                  data-testid="topbar-search-recent-remove"
                  :aria-label="t('search.removeHistoryItem', { term })"
                  class="mr-1 grid size-6 shrink-0 place-items-center rounded-full text-[var(--md-sys-color-on-surface-variant)] transition hover:bg-black/10 hover:text-[var(--md-sys-color-on-surface)] dark:hover:bg-white/10"
                  @mousedown.prevent
                  @click.stop="searchHistory.remove(term)"
                >
                  <UIcon name="i-lucide-x" class="size-3" />
                </button>
              </span>
            </div>
          </div>
          <div v-if="trendingTerms.length > 0" data-testid="topbar-search-trending" class="space-y-2">
            <div class="flex items-center gap-1.5 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
              <UIcon name="i-lucide-flame" class="size-3.5 text-orange-500" />
              <span>{{ t('search.trendingTitle') }}</span>
            </div>
            <div class="grid grid-cols-1 gap-1 sm:grid-cols-2">
              <button
                v-for="(item, index) in trendingTerms"
                :key="item.tagId ?? item.term"
                type="button"
                data-testid="topbar-search-trending-item"
                class="flex h-9 items-center gap-2 rounded-xl px-2.5 text-left text-sm text-[var(--md-sys-color-on-surface)] transition hover:bg-[var(--md-sys-color-surface-container-high)]"
                @mousedown.prevent
                @click="onPickTerm(item.term)"
              >
                <span
                  :class="[
                    'w-4 shrink-0 text-center text-xs font-bold tabular-nums',
                    index < 3 ? 'text-orange-500 dark:text-orange-400' : 'text-[var(--md-sys-color-on-surface-variant)]'
                  ]"
                >
                  {{ index + 1 }}
                </span>
                <span class="truncate">{{ item.term }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <Teleport to="body">
      <Transition name="md-search-expand">
        <div
          v-if="mobileExpanded"
          ref="mobilePanelRef"
          data-testid="topbar-search-mobile-panel"
          class="md-search-overlay fixed inset-0 z-[60] flex flex-col bg-white text-slate-900 sm:hidden dark:bg-slate-900 dark:text-slate-100"
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          :aria-label="t('topbar.searchPlaceholder')"
          @keydown="handleMobileOverlayKeydown"
        >
          <div class="flex h-16 shrink-0 items-center gap-2 border-b border-slate-200 px-3 dark:border-slate-800">
            <md-icon-button
              data-testid="topbar-search-mobile-close"
              type="button"
              class="shrink-0"
              :aria-label="t('common.close')"
              @click="closeOverlay"
            >
              <UIcon name="i-lucide-arrow-left" />
            </md-icon-button>
            <div class="relative flex-1">
              <UIcon name="i-lucide-search" aria-hidden="true" class="absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-slate-400" />
              <input
                ref="mobileInputRef"
                v-model="keyword"
                v-bind="mobileInputAttrs"
                data-testid="topbar-search-mobile"
                :maxlength="mallMode ? 100 : 200"
                type="search"
                autocomplete="off"
                :aria-label="placeholder"
                :placeholder="placeholder"
                class="topbar-search-input ui-focus-ring h-10 w-full rounded-full bg-[var(--md-sys-color-surface-container-high)] pl-11 pr-12 text-[0.9375rem] text-[var(--md-sys-color-on-surface)] transition-colors placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:bg-[var(--md-sys-color-surface-container-lowest)] dark:focus:bg-[var(--md-sys-color-surface-container-highest)]"
                @keydown="onMobileKeydown"
              >
              <md-icon-button
                v-if="keyword"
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
            v-bind="mobileListboxAttrs"
            data-testid="topbar-search-mobile-suggestions"
            class="flex-1 overflow-y-auto px-2 py-2"
          >
            <li
              v-for="(item, index) in items"
              :key="item.id"
              v-bind="mobileOptionAttrs(index)"
              :data-testid="`topbar-search-mobile-suggestion-${index}`"
              :class="[
                'flex h-12 cursor-pointer items-center gap-3 rounded-xl px-3 text-[0.9375rem] transition-colors',
                index === mobileActiveIndex
                  ? 'bg-blue-50 text-blue-600 dark:bg-[var(--md-sys-color-secondary-container)] dark:text-[var(--md-sys-color-on-secondary-container)]'
                  : 'text-slate-600 hover:bg-blue-50 hover:text-blue-600 dark:text-slate-300 dark:hover:bg-slate-800'
              ]"
              @mouseenter="mobileCombobox.setActiveIndex(index)"
              @mousedown.prevent="onPick(item)"
            >
              <UIcon name="i-lucide-search" class="size-4 shrink-0 text-slate-400" />
              <span class="truncate">{{ item.label }}</span>
            </li>
          </ul>
          <div
            v-else-if="showMobileDiscovery"
            :id="mobileDiscoveryId"
            data-testid="topbar-search-mobile-discovery"
            class="flex-1 space-y-5 overflow-y-auto px-4 py-4"
          >
            <div v-if="recentItems.length > 0" class="space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <UIcon name="i-lucide-history" class="size-3.5" />
                  <span>{{ t('search.recentTitle') }}</span>
                </span>
                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  @mousedown.prevent
                  @click="searchHistory.clear()"
                >
                  <UIcon name="i-lucide-trash-2" class="size-3" />
                  <span>{{ t('search.clearHistory') }}</span>
                </button>
              </div>
              <div class="flex flex-wrap gap-2">
                <span
                  v-for="term in recentItems"
                  :key="term"
                  class="inline-flex max-w-full items-center rounded-full bg-slate-100 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <button
                    type="button"
                    data-testid="topbar-search-mobile-recent-item"
                    class="max-w-48 truncate py-1.5 pl-3 pr-1.5 text-left font-medium"
                    @mousedown.prevent
                    @click="onPickTerm(term)"
                  >
                    {{ term }}
                  </button>
                  <button
                    type="button"
                    :aria-label="t('search.removeHistoryItem', { term })"
                    class="mr-1 grid size-6 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-black/10 dark:hover:bg-white/10"
                    @mousedown.prevent
                    @click.stop="searchHistory.remove(term)"
                  >
                    <UIcon name="i-lucide-x" class="size-3" />
                  </button>
                </span>
              </div>
            </div>
            <div v-if="trendingTerms.length > 0" class="space-y-2.5">
              <div class="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <UIcon name="i-lucide-flame" class="size-3.5 text-orange-500" />
                <span>{{ t('search.trendingTitle') }}</span>
              </div>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="item in trendingTerms"
                  :key="item.tagId ?? item.term"
                  type="button"
                  data-testid="topbar-search-mobile-trending-item"
                  class="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  @mousedown.prevent
                  @click="onPickTerm(item.term)"
                >
                  <span>{{ item.term }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
</template>

<style scoped>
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

.topbar-search-list::-webkit-scrollbar-track {
  margin-block: 6px 12px;
}
</style>

<style scoped>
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
