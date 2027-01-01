<script setup lang="ts">
/**
 * @ 提及选人面板：按关键词搜用户，选中后把 { id, label } 抛给宿主。
 * 只负责"选谁"，不关心插入方式——富文本编辑器插节点、纯文本输入插文本各自决定。
 *
 * 面板 Teleport 到 body、贴着 anchor（@ 按钮）fixed 定位：宿主常在可横向滚动的工具栏或 overflow: hidden 的外框里，
 * 就地 absolute 会被裁掉。点面板和按钮以外的地方关闭；上下键挑人、回车确认、Esc 关闭并把焦点还给按钮。
 */
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { fetchSearchResult, type SearchUser } from '../../../features/discovery/api/search'
import { useDebouncedTimer } from '../../../composables/ui/useDebouncedTimer'
import { useFloatingPanel } from '../../../composables/ui/useFloatingPanel'

const props = withDefaults(defineProps<{
  /** 面板是否展开；关闭时清空关键词与结果，避免下次打开闪旧数据。 */
  open: boolean
  /** 打开面板的 @ 按钮：面板贴着它显示，点它不算「点外面」 */
  anchor: HTMLElement | null | undefined
  size?: number
}>(), { size: 6 })

const emit = defineEmits<{
  select: [user: { id: string, label: string }]
  close: []
}>()

const { t } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const listboxId = `mention-picker-${useId().replaceAll(':', '')}`

const panel = ref<HTMLElement | null>(null)
const searchInput = ref<HTMLInputElement>()
const keyword = ref('')
const results = ref<SearchUser[]>([])
const pending = ref(false)
const activeIndex = ref(-1)
// 按搜索结果最多时的高度判断放上方还是下方，免得结果回来时面板翻面
const floating = useFloatingPanel(() => props.anchor, panel, () => props.open, { maxHeight: 320, reserveHeight: 300 })
const activeOptionId = computed(() => activeIndex.value >= 0 ? optionId(activeIndex.value) : undefined)

const DEBOUNCE_MS = 250
const { schedule: scheduleSearch, cancel: cancelScheduledSearch } = useDebouncedTimer(DEBOUNCE_MS)
/** 只认最后一次请求的结果，避免慢响应覆盖快响应。 */
let sequence = 0

function optionId(index: number): string {
  return `${listboxId}-${index}`
}

function showResults(users: SearchUser[]) {
  results.value = users
  activeIndex.value = users.length ? 0 : -1
}

async function runSearch(term: string) {
  const current = ++sequence
  try {
    const page = await fetchSearchResult<SearchUser>(
      { keyword: term, type: 'USER', page: 1, size: props.size },
      { apiBase }
    )
    if (current === sequence) showResults(page.content)
  } catch {
    if (current === sequence) showResults([])
  } finally {
    if (current === sequence) pending.value = false
  }
}

watch(keyword, (value) => {
  cancelScheduledSearch()
  // 作废还没回来的旧关键词请求；防抖期间就显示「搜索中」，不先闪一下「没有找到」
  sequence += 1
  const trimmed = value.trim()
  pending.value = Boolean(trimmed)
  if (!trimmed) {
    showResults([])
    return
  }
  scheduleSearch(() => void runSearch(trimmed))
})

function onDocumentPointerDown(event: PointerEvent) {
  const target = event.target as Node | null
  if (!target || panel.value?.contains(target) || props.anchor?.contains(target)) return
  emit('close')
}

watch(() => props.open, async (open) => {
  if (typeof document === 'undefined') return
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  if (open) {
    document.addEventListener('pointerdown', onDocumentPointerDown)
    await nextTick()
    searchInput.value?.focus({ preventScroll: true })
    return
  }
  cancelScheduledSearch()
  sequence += 1
  keyword.value = ''
  results.value = []
  pending.value = false
  activeIndex.value = -1
}, { immediate: true })

/** 昵称与用户名都可能为空（老库迁移账号），兜底用 id 保证提及始终有可读标签。 */
function displayName(user: SearchUser): string {
  return user.nickname?.trim() || user.username?.trim() || t('common.userFallback', { id: user.id })
}

function pick(user: SearchUser) {
  emit('select', { id: user.id, label: displayName(user) })
}

function moveActive(direction: 1 | -1) {
  const count = results.value.length
  if (!count) return
  activeIndex.value = (activeIndex.value + direction + count) % count
  document.getElementById(optionId(activeIndex.value))?.scrollIntoView({ block: 'nearest' })
}

function pickActive() {
  const user = results.value[activeIndex.value]
  if (user) pick(user)
}

function closeByKeyboard() {
  emit('close')
  props.anchor?.focus({ preventScroll: true })
}

onBeforeUnmount(() => {
  if (typeof document !== 'undefined') document.removeEventListener('pointerdown', onDocumentPointerDown)
})
</script>

<template>
  <Teleport v-if="open" to="body">
    <div
      ref="panel"
      data-testid="mention-picker"
      class="mention-picker"
      :data-placement="floating.placement.value"
      :style="floating.style.value"
    >
      <input
        ref="searchInput"
        v-model="keyword"
        data-testid="mention-picker-search"
        type="search"
        role="combobox"
        aria-autocomplete="list"
        :aria-expanded="results.length > 0"
        :aria-controls="listboxId"
        :aria-activedescendant="activeOptionId"
        :aria-label="t('creator.editor.richText.mention')"
        :placeholder="t('creator.editor.richText.mentionSearch')"
        class="mention-picker__search"
        @keydown.down.prevent="moveActive(1)"
        @keydown.up.prevent="moveActive(-1)"
        @keydown.enter.prevent="pickActive"
        @keydown.esc.prevent.stop="closeByKeyboard"
      >
      <p v-if="pending" class="mention-picker__hint" aria-live="polite">
        {{ t('creator.editor.richText.mentionSearching') }}
      </p>
      <p v-else-if="!keyword.trim()" class="mention-picker__hint">
        {{ t('creator.editor.richText.mentionPrompt') }}
      </p>
      <p v-else-if="!results.length" class="mention-picker__hint" aria-live="polite">
        {{ t('creator.editor.richText.mentionEmpty') }}
      </p>
      <div v-else :id="listboxId" role="listbox" :aria-label="t('creator.editor.richText.mention')" class="mention-picker__list">
        <button
          v-for="(user, index) in results"
          :id="optionId(index)"
          :key="user.id"
          type="button"
          role="option"
          tabindex="-1"
          :aria-selected="index === activeIndex"
          data-testid="mention-picker-option"
          class="mention-picker__option"
          :class="{ 'mention-picker__option--active': index === activeIndex }"
          @pointermove="activeIndex = index"
          @click="pick(user)"
        >
          <img v-if="user.avatar" loading="lazy" decoding="async" :src="user.avatar" alt="" class="mention-picker__avatar" referrerpolicy="no-referrer">
          <span v-else class="mention-picker__avatar mention-picker__avatar--empty">
            <UIcon name="i-lucide-user" class="size-3.5" />
          </span>
          <span class="min-w-0 truncate">{{ displayName(user) }}</span>
        </button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.mention-picker {
  z-index: 90;
  display: flex;
  width: min(16rem, calc(100vw - 16px));
  flex-direction: column;
  gap: 4px;
  overflow: hidden;
  border-radius: 12px;
  padding: 8px;
  color: var(--md-sys-color-on-surface);
  background: var(--md-sys-color-surface-container-high);
  box-shadow: 0 6px 20px rgb(0 0 0 / 18%);
}

.mention-picker__search {
  height: 36px;
  flex: none;
  border-radius: 8px;
  padding: 0 12px;
  color: var(--md-sys-color-on-surface);
  background: var(--md-sys-color-surface-container-highest);
  font-size: 0.875rem;
  outline: none;
}

.mention-picker__search:focus-visible {
  box-shadow: 0 0 0 2px var(--md-sys-color-primary);
}

.mention-picker__hint {
  padding: 10px 8px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
  text-align: center;
}

.mention-picker__list {
  display: grid;
  min-height: 0;
  flex: 1;
  gap: 2px;
  overflow-y: auto;
}

.mention-picker__option {
  display: flex;
  width: 100%;
  min-height: 40px;
  align-items: center;
  gap: 8px;
  border-radius: 8px;
  padding: 0 8px;
  color: inherit;
  font-size: 0.875rem;
  text-align: left;
}

.mention-picker__option--active {
  background: var(--md-sys-color-surface-container-highest);
}

.mention-picker__avatar {
  width: 24px;
  height: 24px;
  flex: none;
  border-radius: 9999px;
  object-fit: cover;
}

.mention-picker__avatar--empty {
  display: grid;
  place-items: center;
  color: var(--md-sys-color-on-surface-variant);
  background: var(--md-sys-color-surface-container-highest);
}
</style>
