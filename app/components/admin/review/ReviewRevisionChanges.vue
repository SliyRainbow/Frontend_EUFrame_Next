<script setup lang="ts">
/**
 * 修订稿差异摘要卡片：按字段汇总待审修订稿与当前线上版本的差异项，供审核员快速定位变更点。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { ArticleTaxonomyTerm, ContentArticleDetail } from '../../../features/content/model/content-article'
import { summarizeRevisionChanges, type ReviewChange } from '../../../features/content/model/content-review-changes'

const props = defineProps<{ current: ContentArticleDetail, proposed: ContentArticleDetail }>()

const CHANGES = 'admin.content.review.changes'
const MAX_NAMES = 5
const { t, locale } = useI18n()

const changes = computed(() => summarizeRevisionChanges(props.current, props.proposed, { termName })
  .map(change => ({ kind: change.kind, ...describe(change) })))

function termName(term: ArticleTaxonomyTerm): string {
  return locale.value.startsWith('zh') ? term.termNameZh : term.termNameEn || term.termNameZh
}

function names(values: string[]): string {
  const named = values.filter(Boolean)
  const shown = named.slice(0, MAX_NAMES).join(t(`${CHANGES}.separator`))
  return named.length > MAX_NAMES ? t(`${CHANGES}.andMore`, { names: shown, count: named.length - MAX_NAMES }) : shown
}

function describe(change: ReviewChange): { label: string, lines: string[] } {
  switch (change.kind) {
    case 'title':
      return { label: t(`${CHANGES}.title`), lines: [t(`${CHANGES}.fromTo`, { before: change.before, after: change.after })] }
    case 'rating':
    case 'visibility':
      return {
        label: t(`${CHANGES}.${change.kind}`),
        lines: [t(`${CHANGES}.fromTo`, { before: t(`creator.${change.kind}.${change.before}`), after: t(`creator.${change.kind}.${change.after}`) })]
      }
    case 'tags':
    case 'taxonomy':
      return { label: t(`${CHANGES}.${change.kind}`), lines: counted(change.added, change.removed, []) }
    case 'details':
      return { label: t(`${CHANGES}.details`), lines: [change.fields.map(field => t(`${CHANGES}.fields.${field}`)).join(t(`${CHANGES}.separator`))] }
    case 'items':
      return { label: t(`${CHANGES}.units.${change.unit}`), lines: counted(change.added, change.removed, change.changed) }
    case 'itemOrder':
      return { label: t(`${CHANGES}.units.${change.unit}`), lines: [t(`${CHANGES}.reordered`)] }
    default:
      return { label: t(`${CHANGES}.${change.kind}`), lines: [t(`${CHANGES}.changed`)] }
  }
}

function counted(added: string[], removed: string[], changed: string[]): string[] {
  return ([['added', added], ['removed', removed], ['modified', changed]] as const)
    .filter(([, values]) => values.length)
    .map(([key, values]) => {
      const listed = names(values)
      return t(`${CHANGES}.${key}`, { count: values.length }) + (listed ? t(`${CHANGES}.colon`) + listed : '')
    })
}
</script>

<template>
  <section data-testid="review-revision-changes" class="revision-changes">
    <header class="flex items-start gap-2.5">
      <span class="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
        <UIcon name="i-lucide-git-compare-arrows" class="size-4" />
      </span>
      <div>
        <h2>{{ t(`${CHANGES}.heading`) }}</h2>
        <p>{{ t(`${CHANGES}.hint`) }}</p>
      </div>
    </header>
    <ul v-if="changes.length">
      <li v-for="(change, index) in changes" :key="`${change.kind}-${index}`" :data-testid="`review-change-${change.kind}`">
        <strong>{{ change.label }}</strong>
        <span v-for="line in change.lines" :key="line">{{ line }}</span>
      </li>
    </ul>
    <p v-else class="revision-changes__none">{{ t(`${CHANGES}.none`) }}</p>
  </section>
</template>

<style scoped>
.revision-changes {
  display: grid;
  gap: 14px;
  padding: 18px 20px;
  border-radius: var(--md-sys-shape-large, 16px);
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 75%, transparent);
  background: var(--md-sys-color-surface-container-lowest);
}

.revision-changes h2 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
}

.revision-changes header p,
.revision-changes__none {
  margin: 2px 0 0;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 12px;
}

.revision-changes ul {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 10px 12px;
  list-style: none;
  border-radius: 12px;
  background: var(--md-sys-color-surface-container-low);
}

.revision-changes li {
  display: grid;
  grid-template-columns: 6.5rem minmax(0, 1fr);
  column-gap: 12px;
  font-size: 12.5px;
}

.revision-changes li strong {
  grid-row: span 3;
  font-weight: 600;
  color: var(--md-sys-color-on-surface);
}

.revision-changes li span {
  grid-column: 2;
  color: var(--md-sys-color-on-surface-variant);
  overflow-wrap: anywhere;
}

@media (max-width: 700px) {
  .revision-changes li {
    grid-template-columns: 1fr;
  }
  .revision-changes li strong,
  .revision-changes li span {
    grid-column: 1;
    grid-row: auto;
  }
}
</style>
