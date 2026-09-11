<script setup lang="ts">
/**
 * @ 提及选人面板：按关键词搜用户，选中后把 { id, label } 抛给宿主编辑器。
 * 只负责"选谁"，不关心插入方式——富文本编辑器插节点、纯文本输入插文本各自决定。
 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { fetchSearchResult, type SearchUser } from '../../../services/search/search'

const props = withDefaults(defineProps<{
  /** 面板是否展开；关闭时清空关键词与结果，避免下次打开闪旧数据。 */
  open: boolean
  size?: number
}>(), { size: 6 })

const emit = defineEmits<{
  select: [user: { id: string, label: string }]
  close: []
}>()

const { t } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

const keyword = ref('')
const results = ref<SearchUser[]>([])
const pending = ref(false)
const searchInput = ref<HTMLInputElement>()

const DEBOUNCE_MS = 250
let timer: ReturnType<typeof setTimeout> | null = null
/** 只认最后一次请求的结果，避免慢响应覆盖快响应。 */
let sequence = 0

function clearTimer() {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
}

async function runSearch(value: string) {
  const trimmed = value.trim()
  if (!trimmed) {
    results.value = []
    return
  }
  const current = ++sequence
  pending.value = true
  try {
    const page = await fetchSearchResult<SearchUser>(
      { keyword: trimmed, type: 'USER', page: 1, size: props.size },
      { apiBase }
    )
    if (current === sequence) results.value = page.content
  } catch {
    if (current === sequence) results.value = []
  } finally {
    if (current === sequence) pending.value = false
  }
}

watch(keyword, (value) => {
  clearTimer()
  timer = setTimeout(() => void runSearch(value), DEBOUNCE_MS)
})

watch(() => props.open, (open) => {
  if (open) {
    void nextTickFocus()
    return
  }
  clearTimer()
  sequence += 1
  keyword.value = ''
  results.value = []
  pending.value = false
})

async function nextTickFocus() {
  await new Promise(resolve => setTimeout(resolve, 0))
  searchInput.value?.focus()
}

/** 昵称与用户名都可能为空（老库迁移账号），兜底用 id 保证提及始终有可读标签。 */
function displayName(user: SearchUser): string {
  return user.nickname?.trim() || user.username?.trim() || `用户${user.id}`
}

function pick(user: SearchUser) {
  emit('select', { id: user.id, label: displayName(user) })
}

onBeforeUnmount(clearTimer)
</script>

<template>
  <div
    v-if="open"
    data-testid="mention-picker"
    class="absolute z-30 mt-1 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900"
  >
    <input
      ref="searchInput"
      v-model="keyword"
      data-testid="mention-picker-search"
      type="search"
      :placeholder="t('creator.editor.richText.mentionSearch')"
      class="h-9 w-full rounded-lg bg-slate-100 px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)] dark:bg-slate-800"
      @keydown.esc.prevent="emit('close')"
    >
    <p v-if="pending" class="px-2 py-3 text-center text-xs text-slate-400">
      {{ t('creator.editor.richText.mentionSearching') }}
    </p>
    <p v-else-if="keyword.trim() && !results.length" class="px-2 py-3 text-center text-xs text-slate-400">
      {{ t('creator.editor.richText.mentionEmpty') }}
    </p>
    <ul v-else-if="results.length" class="mt-1 max-h-56 space-y-0.5 overflow-y-auto">
      <li v-for="user in results" :key="user.id">
        <button
          type="button"
          data-testid="mention-picker-option"
          class="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition hover:bg-slate-100 dark:hover:bg-slate-800"
          @click="pick(user)"
        >
          <img
            v-if="user.avatar"
            :src="user.avatar"
            alt=""
            class="size-6 shrink-0 rounded-full object-cover"
          >
          <span v-else class="grid size-6 shrink-0 place-items-center rounded-full bg-slate-200 dark:bg-slate-700">
            <UIcon name="i-lucide-user" class="size-3.5 text-slate-500" />
          </span>
          <span class="truncate">{{ displayName(user) }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>
