<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n, useRouter, useRuntimeConfig } from '#imports'
import { useSearchSuggestions } from '../../composables/content/useSearch'

const props = defineProps<{
  apiBase?: string
}>()

const { t } = useI18n()
const router = useRouter()
const config = useRuntimeConfig()
const apiBase = computed(() => props.apiBase ?? (config.public.apiBase as string | undefined))

const keyword = ref('')
const isOpen = ref(false)
const activeIndex = ref(-1)
const inputRef = ref<HTMLInputElement | null>(null)
const mobileInputRef = ref<HTMLInputElement | null>(null)
const mobileExpanded = ref(false)

const { suggestions, run: runSuggestions, reset: resetSuggestions } = useSearchSuggestions({
  apiBase: apiBase.value
})

const items = computed<string[]>(() => {
  const list = suggestions.value
  const trimmed = keyword.value.trim()
  if (trimmed && !list.includes(trimmed)) {
    return [trimmed, ...list]
  }
  return list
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

function openPanel() {
  if (keyword.value.trim() || suggestions.value.length > 0) {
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

function submit(target?: string) {
  const value = (target ?? keyword.value).trim()
  if (!value) return
  void router.push({ path: '/search', query: { q: value } })
  closePanel()
  closeMobile()
  inputRef.value?.blur()
  mobileInputRef.value?.blur()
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
    case 'Enter': {
      const picked = items.value[activeIndex.value]
      submit(picked)
      break
    }
    case 'Escape':
      closePanel()
      closeMobile()
      break
  }
}

function onPick(item: string) {
  keyword.value = item
  submit(item)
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

<template>
  <div data-testid="topbar-search-wrap" class="relative hidden min-w-0 flex-1 sm:block sm:max-w-2xl">
    <UIcon name="i-lucide-search" class="absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-slate-400" />
    <input
      ref="inputRef"
      v-model="keyword"
      data-testid="topbar-search"
      type="search"
      autocomplete="off"
      :placeholder="t('topbar.searchPlaceholder')"
      class="h-10 w-full rounded-xl bg-slate-100 pl-11 pr-4 text-[0.9375rem] outline-none ring-blue-500/20 placeholder:text-slate-400 focus:ring-4 dark:bg-slate-800 dark:text-slate-100"
      @focus="openPanel"
      @input="openPanel"
      @keydown="onKeydown"
      @blur="onBlur"
    >
    <ul
      v-if="showPanel"
      data-testid="topbar-search-suggestions"
      class="absolute left-0 right-0 top-12 z-40 max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl shadow-slate-950/10 dark:border-slate-800 dark:bg-slate-900"
    >
      <li
        v-for="(item, index) in items"
        :key="item"
        :data-testid="`topbar-search-suggestion-${index}`"
        :class="[
          'flex h-10 cursor-pointer items-center gap-2 px-3 text-[0.9375rem]',
          index === activeIndex
            ? 'bg-blue-50 text-blue-600 dark:bg-slate-800 dark:text-blue-300'
            : 'text-slate-600 hover:bg-blue-50 hover:text-blue-600 dark:text-slate-300 dark:hover:bg-slate-800'
        ]"
        @mouseenter="activeIndex = index"
        @mousedown.prevent="onPick(item)"
      >
        <UIcon name="i-lucide-search" class="size-4 shrink-0 text-slate-400" />
        <span class="truncate">{{ item }}</span>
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
          <button
            data-testid="topbar-search-mobile-close"
            type="button"
            class="grid size-10 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            :aria-label="t('common.menu')"
            @click="closeMobile"
          >
            <UIcon name="i-lucide-arrow-left" class="size-5" />
          </button>
          <div class="relative flex-1">
            <UIcon name="i-lucide-search" class="absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-slate-400" />
            <input
              ref="mobileInputRef"
              v-model="keyword"
              data-testid="topbar-search-mobile"
              type="search"
              autocomplete="off"
              :placeholder="t('topbar.searchPlaceholder')"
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
            :key="item"
            :data-testid="`topbar-search-mobile-suggestion-${index}`"
            class="flex h-12 cursor-pointer items-center gap-3 rounded-xl px-3 text-[0.9375rem] text-slate-600 hover:bg-blue-50 hover:text-blue-600 dark:text-slate-300 dark:hover:bg-slate-800"
            @mousedown.prevent="onPick(item)"
          >
            <UIcon name="i-lucide-search" class="size-4 shrink-0 text-slate-400" />
            <span class="truncate">{{ item }}</span>
          </li>
        </ul>
      </div>
    </Transition>
  </Teleport>
</template>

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
