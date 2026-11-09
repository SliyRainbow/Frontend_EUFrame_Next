<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ArticleRichText from '../content/detail/ArticleRichText.vue'
import type { DocumentDetail, DocumentSummary } from '../../features/content/model/documentation'

const props = defineProps<{ document: DocumentDetail; related: DocumentSummary[] }>()
const { t, locale } = useI18n()
const body = ref<HTMLElement | null>(null)
const headings = ref<Array<{ id: string; title: string; level: number }>>([])
let mounted = false
async function buildOutline() {
  if (!mounted) return
  await nextTick()
  if (!mounted) return
  headings.value = [...(body.value?.querySelectorAll<HTMLElement>('h1,h2,h3') ?? [])].map((element, index) => {
    element.id = `document-section-${index + 1}`
    element.style.scrollMarginTop = '1rem'
    return { id: element.id, title: element.textContent ?? '', level: Number(element.tagName[1]) }
  })
}
onMounted(() => { mounted = true; void buildOutline() })
onBeforeUnmount(() => { mounted = false })
watch(() => props.document.bodyHtml, buildOutline)
function scrollToHeading(id: string) { body.value?.querySelector<HTMLElement>(`#${id}`)?.scrollIntoView({ block: 'start' }) }
</script>

<template>
  <div data-testid="documentation-reader" class="mx-auto grid max-w-7xl items-start gap-7 py-3 lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_12rem]">
    <aside class="documentation-sidebar min-w-0 lg:sticky lg:top-0">
      <NuxtLink to="/docs" class="inline-flex items-center gap-2 text-sm text-[var(--md-sys-color-primary)]"><UIcon name="i-lucide-arrow-left" class="size-4" />{{ t('documentation.back') }}</NuxtLink>
      <details class="mt-5 rounded-xl bg-[var(--md-sys-color-surface-container-low)] p-3 lg:hidden"><summary class="cursor-pointer font-medium">{{ document.categoryTitle }}</summary><nav class="mt-2 space-y-1"><NuxtLink v-for="item in related" :key="item.id" :to="`/docs/${item.slug}`" class="block rounded-lg p-2" :aria-current="item.id === document.id ? 'page' : undefined">{{ item.title }}</NuxtLink></nav></details>
      <nav class="mt-6 hidden space-y-1 lg:block" :aria-label="document.categoryTitle"><p class="mb-3 text-sm font-semibold">{{ document.categoryTitle }}</p><NuxtLink v-for="item in related" :key="item.id" :to="`/docs/${item.slug}`" class="block rounded-xl px-3 py-2.5 text-sm" :class="item.id === document.id ? 'bg-[var(--md-sys-color-secondary-container)]' : ''" :aria-current="item.id === document.id ? 'page' : undefined">{{ item.title }}</NuxtLink></nav>
    </aside>
    <article class="min-w-0 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-5 sm:p-8">
      <header class="mb-8 space-y-4 border-b border-[var(--md-sys-color-outline-variant)] pb-6">
        <h1 class="break-words text-3xl font-bold leading-snug">{{ document.title }}</h1>
        <p v-if="document.summary" class="leading-7 text-[var(--md-sys-color-on-surface-variant)]">{{ document.summary }}</p>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('documentation.updated', { date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(document.updatedAt)) }) }}</p>
        <details v-if="headings.length" class="xl:hidden"><summary class="cursor-pointer text-sm font-medium">{{ t('documentation.toc') }}</summary><nav class="mt-3 space-y-2"><a v-for="heading in headings" :key="heading.id" :href="`#${heading.id}`" class="block text-sm text-[var(--md-sys-color-primary)]" @click.prevent="scrollToHeading(heading.id)">{{ heading.title }}</a></nav></details>
      </header>
      <div ref="body"><ArticleRichText :html="document.bodyHtml" variant="reading" /></div>
    </article>
    <aside v-if="headings.length" data-testid="documentation-outline" class="documentation-sidebar sticky top-0 hidden min-w-0 xl:block"><p class="mb-4 text-sm font-semibold">{{ t('documentation.toc') }}</p><nav class="space-y-3"><a v-for="heading in headings" :key="heading.id" :href="`#${heading.id}`" class="block text-sm leading-5 text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)]" :class="heading.level === 3 ? 'pl-3' : ''" @click.prevent="scrollToHeading(heading.id)">{{ heading.title }}</a></nav></aside>
  </div>
</template>

<style scoped>
@media (min-width: 64rem) {
  .documentation-sidebar {
    max-height: max(8rem, calc(100dvh - 14rem));
    overflow-y: auto;
    scrollbar-width: thin;
    overscroll-behavior-y: contain;
  }
}
</style>
