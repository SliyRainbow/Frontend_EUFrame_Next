<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useI18n } from '#imports'
import { useElementWidth } from '../../../composables/ui/useElementWidth'

const props = defineProps<{ tags: readonly string[] }>()
const emit = defineEmits<{ 'open-change': [open: boolean] }>()
const { t } = useI18n()
const tags = computed(() => [...new Set(props.tags.map(tag => tag.trim()).filter(Boolean))])
const row = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const open = ref(false)
const tagsId = `card-tags-${useId()}`
const width = useElementWidth(row)
const limit = computed(() => width.value >= 336 ? 4 : width.value >= 256 ? 3 : width.value >= 176 ? 2 : 1)
const visibleTags = computed(() => open.value ? tags.value : tags.value.slice(0, limit.value))
const remaining = computed(() => Math.max(0, tags.value.length - limit.value))
watch(open, value => emit('open-change', value))

async function collapse(event: KeyboardEvent) {
  if (!open.value) return
  event.preventDefault()
  event.stopPropagation()
  open.value = false
  await nextTick()
  trigger.value?.focus({ preventScroll: true })
}

// 内容更换时收起；宽度变化只调整默认数量，不打断用户查看全部标签。
watch(tags, () => {
  open.value = false
})
onBeforeUnmount(() => { if (open.value) emit('open-change', false) })
</script>

<template>
  <div
    v-show="tags.length"
    :id="tagsId"
    ref="row"
    data-testid="content-card-tags"
    :data-expanded="String(open)"
    class="content-card-tags flex min-w-0 items-center gap-1.5"
    :class="{ 'flex-wrap': open }"
    :style="{ '--tag-count': visibleTags.length, '--more-space': remaining ? '3rem' : '0px' }"
    @keydown.esc="collapse"
  >
    <NuxtLink
      v-for="tag in visibleTags"
      :key="tag"
      :to="{ path: '/search', query: { tag } }"
      :aria-label="t('contentMeta.browseTag', { tag })"
      :title="tag"
      class="content-card-tags__chip relative z-20 min-w-0"
    >
      <span :class="open ? 'min-w-0 whitespace-normal [overflow-wrap:anywhere]' : 'truncate'">{{ tag }}</span>
    </NuxtLink>
    <button
      v-if="remaining || open"
      ref="trigger"
      type="button"
      data-testid="content-card-tags-more"
      :aria-label="open ? t('contentMeta.collapseTags') : t('contentMeta.moreTags', { count: remaining })"
      :aria-expanded="open"
      :aria-controls="tagsId"
      class="content-card-tags__chip content-card-tags__more relative z-20 shrink-0 tabular-nums"
      @click.stop="open = !open"
    >{{ open ? t('contentMeta.collapseTags') : `+${remaining}` }}</button>
  </div>
</template>

<style scoped>
.content-card-tags {
  container-type: inline-size;
}

.content-card-tags[data-expanded="false"] > a {
  max-width: calc((100cqw - var(--more-space) - (var(--tag-count) - 1) * 6px) / var(--tag-count));
}

.content-card-tags[data-expanded="true"] > a {
  max-width: 100%;
}

.content-card-tags__chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-primary-container);
  padding: 4px 8px;
  color: var(--md-sys-color-on-primary-container);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
  cursor: pointer;
}

.content-card-tags__chip:hover {
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
}

.content-card-tags__chip:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}

.content-card-tags__more {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}

</style>
