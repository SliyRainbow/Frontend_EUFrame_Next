<script setup lang="ts">
/**
 * 顶栏搜索组件：在前台与周边商城语境下提供即时搜索联想下拉与移动端全屏展开层。
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import { useSearchSuggestions } from '../../composables/search/useSearch'
import { fetchSuggestions } from '../../features/discovery/api/search'
import { fetchStorefrontSuggestions } from '../../features/commerce/api/storefront'
import { useAuthSession } from '../../composables/auth/useAuthSession'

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
const activeIndex = ref(-1)
const inputRef = ref<HTMLInputElement | null>(null)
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

const items = computed<SearchEntry[]>(() => {
  const list = suggestions.value
  const trimmed = keyword.value.trim()
  const base = trimmed && !list.includes(trimmed) ? [trimmed, ...list] : list
  return base.map(label => ({ id: label, label }))
})

const showPanel = computed(() => isOpen.value && items.value.length > 0)
const showMobileSuggestions = computed(() => mobileExpanded.value && items.value.length > 0)

watch(keyword, (value) => {
  activeIndex.value = -1
  if (!value.trim()) {
    resetSuggestions()
    return
  }
  runSuggestions(value)
})

watch(mallMode, () => {
  resetSuggestions()
  activeIndex.value = -1
})

watch(() => sessionKey.value, () => {
  resetSuggestions()
  if (isOpen.value && keyword.value.trim()) runSuggestions(keyword.value)
})

function openPanel() {
  if (keyword.value.trim() || suggestions.value.length > 0) {
    isOpen.value = true
  }
}

function closePanel() {
  isOpen.value = false
  activeIndex.value = -1
}

let closeTimer: number | null = null

function clearSearch(mobile = false) {
  keyword.value = ''
  activeIndex.value = -1
  if (closeTimer != null) {
    window.clearTimeout(closeTimer)
    closeTimer = null
  }
  ;(mobile ? mobileInputRef : inputRef).value?.focus()
}

async function openOverlay() {
  mobileExpanded.value = true
  await nextTick()
  mobileInputRef.value?.focus()
}

function closeOverlay() {
  mobileExpanded.value = false
}

function closeAll() {
  closePanel()
  mobileExpanded.value = false
  inputRef.value?.blur()
  mobileInputRef.value?.blur()
}

function submitContent(target?: string) {
  const value = (target ?? keyword.value).trim()
  if (!value) return
  if (mallMode.value) {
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
  if (next < 0) activeIndex.value = items.value.length - 1
  else if (next >= items.value.length) activeIndex.value = 0
  else activeIndex.value = next
}

function onPick(entry: SearchEntry) {
  keyword.value = entry.label
  submitContent(entry.label)
}

function onEnter() {
  const picked = items.value[activeIndex.value]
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
      mobileExpanded.value = false
      break
  }
}

function onBlur() {
  if (closeTimer != null) window.clearTimeout(closeTimer)
  closeTimer = window.setTimeout(() => {
    closePanel()
    closeTimer = null
  }, 120)
}

onBeforeUnmount(() => {
  if (closeTimer != null) {
    window.clearTimeout(closeTimer)
    closeTimer = null
  }
  resetSuggestions()
})

defineExpose({ open: openOverlay, close: closeOverlay })
</script>

<template>
  <div data-testid="topbar-search-wrap" class="relative hidden min-w-0 flex-1 sm:block sm:max-w-2xl">
      <UIcon name="i-lucide-search" class="pointer-events-none absolute left-3.5 top-1/2 z-10 size-4.5 -translate-y-1/2 text-[var(--md-sys-color-on-surface-variant)]" />
      <input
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
              @click="closeOverlay"
            >
              <UIcon name="i-lucide-arrow-left" />
            </md-icon-button>
            <div class="relative flex-1">
              <UIcon name="i-lucide-search" class="absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-slate-400" />
              <input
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
              <UIcon name="i-lucide-search" class="size-4 shrink-0 text-slate-400" />
              <span class="truncate">{{ item.label }}</span>
            </li>
          </ul>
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

.topbar-search-input:focus-visible {
  outline: none;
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
