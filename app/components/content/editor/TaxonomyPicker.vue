<script setup lang="ts">
/**
 * 投稿编辑器的子分类选择：按内容分区拉取分类目录，按维度分组渲染可切换标签。
 *
 * 尊重每个维度的选择模式——MULTI 维度可多选，SINGLE 维度点新的会取消同维度里旧的。
 * 后端对提交的 term 会再次按 type 与模式校验，这里只做交互约束。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { fetchContentTaxonomy, type ContentTaxonomyDimension, type ContentType } from '../../../features/content/api/content-taxonomy'

const props = defineProps<{ type: ContentType; modelValue: string[] }>()
const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>()

const { locale } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

const dimensions = ref<ContentTaxonomyDimension[]>([])

const selected = computed(() => new Set(props.modelValue))

function label(zh: string, en: string): string {
  return locale.value.startsWith('zh') ? zh : (en || zh)
}

async function load(type: ContentType) {
  try {
    const catalog = await fetchContentTaxonomy({ type, activeOnly: true, apiBase })
    dimensions.value = catalog.dimensions
  } catch {
    // 目录加载失败不阻塞投稿——分类是可选项，静默降级为不显示。
    dimensions.value = []
  }
}

watch(() => props.type, (type) => { void load(type) }, { immediate: true })

function toggle(dimension: ContentTaxonomyDimension, termId: string) {
  const next = new Set(props.modelValue)
  const isSelected = next.has(termId)
  if (dimension.selectionMode === 'SINGLE') {
    dimension.terms.forEach(term => next.delete(term.id))
    if (!isSelected) next.add(termId)
  } else if (isSelected) {
    next.delete(termId)
  } else {
    next.add(termId)
  }
  emit('update:modelValue', [...next])
}
</script>

<template>
  <div v-if="dimensions.length" class="grid gap-3" data-testid="taxonomy-picker">
    <div v-for="dimension in dimensions" :key="dimension.id" class="grid gap-1.5">
      <span class="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
        {{ label(dimension.nameZh, dimension.nameEn) }}
      </span>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="term in dimension.terms"
          :key="term.id"
          type="button"
          class="taxonomy-chip"
          :class="{ 'taxonomy-chip--active': selected.has(term.id) }"
          :aria-pressed="selected.has(term.id)"
          :data-testid="`taxonomy-chip-${term.key}`"
          @click="toggle(dimension, term.id)"
        >
          {{ label(term.nameZh, term.nameEn) }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.taxonomy-chip {
  border-radius: 9999px;
  border: 1px solid var(--md-sys-color-outline-variant);
  padding: 0.25rem 0.75rem;
  font-size: 0.8125rem;
  line-height: 1.25rem;
  color: var(--md-sys-color-on-surface-variant);
  transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
}
.taxonomy-chip:hover {
  background: var(--md-sys-color-surface-container-high);
}
.taxonomy-chip--active {
  border-color: transparent;
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-weight: 600;
}
</style>
