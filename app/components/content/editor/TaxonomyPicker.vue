<script setup lang="ts">
/**
 * 投稿编辑器的子分类选择器：按内容主分区拉取启用子分类，支持一级与二级子分类多选。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { fetchContentTaxonomy, type ContentTaxonomyTerm, type ContentType } from '../../../features/content/api/taxonomy'

const props = defineProps<{ type: ContentType; modelValue: string[] }>()
const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>()

const { locale, t } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const requests = useRequestScope(() => props.type)

const terms = ref<ContentTaxonomyTerm[]>([])
const loading = ref(false)
const error = ref(false)
const selected = computed(() => new Set(props.modelValue))

const orderedTerms = computed<Array<{ term: ContentTaxonomyTerm; parentName: string | null }>>(() => {
  const byId = new Map(terms.value.map(item => [item.id, item]))
  const roots = terms.value.filter(item => !item.parentId || !byId.has(item.parentId))
  const childrenMap = new Map<string, ContentTaxonomyTerm[]>()
  for (const item of terms.value) {
    if (item.parentId && byId.has(item.parentId)) {
      const list = childrenMap.get(item.parentId) ?? []
      list.push(item)
      childrenMap.set(item.parentId, list)
    }
  }
  const flattened: Array<{ term: ContentTaxonomyTerm; parentName: string | null }> = []
  for (const root of roots) {
    flattened.push({ term: root, parentName: null })
    for (const child of childrenMap.get(root.id) ?? []) {
      flattened.push({ term: child, parentName: label(root.nameZh, root.nameEn) })
    }
  }
  return flattened
})

function label(zh: string, en: string): string {
  return locale.value.startsWith('zh') ? zh : (en || zh)
}

async function load(type: ContentType) {
  const request = requests.begin(true)
  terms.value = []
  loading.value = true
  error.value = false
  try {
    const catalog = await fetchContentTaxonomy({ type, activeOnly: true, apiBase, signal: request.signal })
    if (!request.current()) return
    terms.value = catalog.terms.filter(term => term.articleType === type && term.active)
  } catch {
    if (!request.current()) return
    terms.value = []
    error.value = true
  } finally {
    request.finish()
    if (request.current()) loading.value = false
  }
}

watch(() => props.type, (type) => { void load(type) }, { immediate: true })

function toggle(termId: string) {
  const next = new Set(props.modelValue)
  if (next.has(termId)) {
    next.delete(termId)
  } else {
    next.add(termId)
  }
  emit('update:modelValue', [...next])
}
</script>

<template>
  <p
    v-if="loading"
    data-testid="taxonomy-picker-loading"
    role="status"
    aria-busy="true"
    class="text-xs text-[var(--md-sys-color-on-surface-variant)]"
  >
    {{ t('creator.editor.categoryLoading') }}
  </p>
  <div
    v-else-if="error"
    data-testid="taxonomy-picker-error"
    role="alert"
    class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--md-sys-color-error-container)] px-3 py-2 text-xs text-[var(--md-sys-color-on-error-container)]"
  >
    <span>{{ t('creator.editor.categoryLoadFailed') }}</span>
    <button
      type="button"
      data-testid="taxonomy-picker-retry"
      class="taxonomy-retry-button"
      @click="load(props.type)"
    >
      {{ t('creator.editor.categoryRetry') }}
    </button>
  </div>
  <div v-else-if="orderedTerms.length" class="flex flex-wrap gap-2" data-testid="taxonomy-picker">
    <button
      v-for="entry in orderedTerms"
      :key="entry.term.id"
      type="button"
      class="taxonomy-chip"
      :class="{ 'taxonomy-chip--active': selected.has(entry.term.id) }"
      :aria-pressed="selected.has(entry.term.id)"
      :data-testid="`taxonomy-chip-${entry.term.key}`"
      @click="toggle(entry.term.id)"
    >
      <span v-if="entry.parentName" class="opacity-70">{{ entry.parentName }} / </span>{{ label(entry.term.nameZh, entry.term.nameEn) }}
    </button>
  </div>
  <p
    v-else
    data-testid="taxonomy-picker-empty"
    class="text-xs text-[var(--md-sys-color-on-surface-variant)]"
  >
    {{ t('creator.editor.categoryEmpty') }}
  </p>
</template>

<style scoped>
.taxonomy-chip {
  border-radius: 9999px;
  border: none;
  background: var(--md-sys-color-surface-container);
  padding: 0.25rem 0.75rem;
  font-size: 0.8125rem;
  line-height: 1.25rem;
  color: var(--md-sys-color-on-surface-variant);
  transition: background-color 120ms ease, color 120ms ease;
}
.taxonomy-chip:hover {
  background: var(--md-sys-color-surface-container-high);
}
.taxonomy-chip--active {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-weight: 600;
}
.taxonomy-retry-button {
  flex-shrink: 0;
  border-radius: 9999px;
  padding: 0.25rem 0.625rem;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
  transition: background-color 120ms ease;
}
.taxonomy-retry-button:hover {
  background: color-mix(in srgb, currentColor 10%, transparent);
}
</style>
