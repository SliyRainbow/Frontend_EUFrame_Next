<script setup lang="ts">
/**
 * 投稿编辑器的子分类选择器：按内容主分区拉取启用子分类，支持一级与二级子分类多选。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { fetchContentTaxonomy, type ContentTaxonomyTerm, type ContentType } from '../../../features/content/api/taxonomy'

const props = defineProps<{ type: ContentType; modelValue: string[] }>()
const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>()

const { locale } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

const terms = ref<ContentTaxonomyTerm[]>([])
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
  try {
    const catalog = await fetchContentTaxonomy({ type, activeOnly: true, apiBase })
    terms.value = catalog.terms.filter(term => term.articleType === type && term.active)
  } catch {
    terms.value = []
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
  <div v-if="orderedTerms.length" class="flex flex-wrap gap-2" data-testid="taxonomy-picker">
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
</style>
