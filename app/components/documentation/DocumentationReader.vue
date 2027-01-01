<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useDocumentationOutline } from '../../composables/content/useDocumentationOutline'
import { useViewportPinnedBar } from '../../composables/ui/useViewportPinnedBar'
import { documentationRoutes } from '../../config/documentation'
import type { DocumentDetail, DocumentSummary } from '../../features/content/model/documentation'
import { richTextToPlainText } from '../../features/content/presentation/richTextSanitizer'
import { formatBusinessTimestamp } from '../../utils/dateTime'
import RichTextContent from '../shared/RichTextContent.vue'
import DocumentationMobileSheet from './DocumentationMobileSheet.vue'

const DEVELOPER_GUIDE_SLUGS = new Set(['openapi', 'oauth', 'integrations'])
const props = defineProps<{ document: DocumentDetail, related: DocumentSummary[] }>()
const { t, locale } = useI18n()

const isDeveloperGuide = computed(() =>
  DEVELOPER_GUIDE_SLUGS.has(props.document.slug)
  || props.document.slug.startsWith('open-api-')
  || props.related.some(item => DEVELOPER_GUIDE_SLUGS.has(item.slug) || item.slug.startsWith('open-api-'))
)

const body = ref<HTMLElement | null>(null)
const mobileBarRef = ref<HTMLElement | null>(null)
const mobileBarSpacerRef = ref<HTMLElement | null>(null)
const navSheetOpen = ref(false)
const tocSheetOpen = ref(false)

const {
  isPinned: mobileBarPinned,
  pinnedStyle: mobileBarPinnedStyle,
  spacerStyle: mobileBarSpacerStyle
} = useViewportPinnedBar(mobileBarRef, mobileBarSpacerRef, {
  fullBleed: true,
  pinAtRest: true,
  maxWidthPx: 1023
})

const {
  headings,
  activeHeadingId,
  activeHeading,
  isScrolledDown,
  scrollToHeading,
  scrollToTop
} = useDocumentationOutline(body, () => props.document.bodyHtml)

const formattedUpdatedAt = computed(() => t('documentation.updated', {
  date: formatBusinessTimestamp(props.document.updatedAt, {
    locale: locale.value,
    preset: 'mediumDate'
  })
}))

const readingMinutes = computed(() => {
  const text = richTextToPlainText(props.document.bodyHtml)
  const cjkCount = (text.match(/[\u4E00-\u9FFF]/g) ?? []).length
  const wordCount = text.replace(/[\u4E00-\u9FFF]/g, ' ').trim().split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.round((cjkCount / 420) + (wordCount / 220)))
})

const adjacentGuides = computed(() => {
  const index = props.related.findIndex(item => item.id === props.document.id)
  if (index < 0) return { prev: null, next: null }
  return {
    prev: index > 0 ? props.related[index - 1] ?? null : null,
    next: index + 1 < props.related.length ? props.related[index + 1] ?? null : null
  }
})

watch(() => props.document.id, () => {
  navSheetOpen.value = false
  tocSheetOpen.value = false
})

function selectHeadingFromSheet(id: string) {
  tocSheetOpen.value = false
  scrollToHeading(id)
}

function handleBackToTop() {
  tocSheetOpen.value = false
  scrollToTop()
}
</script>

<template>
  <div data-testid="documentation-reader" class="mx-auto max-w-7xl pb-3 max-lg:-mx-4 max-lg:-mt-4 max-lg:px-4 max-sm:px-4 sm:max-lg:-mx-5 sm:max-lg:-mt-5 sm:max-lg:px-5 lg:py-3">
    <!-- Mobile & small-tablet sticky MDUI local context bar -->
    <div
      v-show="mobileBarPinned"
      ref="mobileBarSpacerRef"
      data-viewport-pinned-spacer="true"
      aria-hidden="true"
      class="pointer-events-none w-full lg:hidden"
      :style="mobileBarSpacerStyle"
    />
    <div
      ref="mobileBarRef"
      data-testid="documentation-mobile-bar"
      :data-viewport-pinned="mobileBarPinned ? 'true' : undefined"
      :data-viewport-pinned-bleed="mobileBarPinned ? 'true' : undefined"
      :style="mobileBarPinnedStyle"
      class="documentation-mobile-bar sticky -top-4 z-20 -mx-4 mb-4 flex min-h-13 items-center justify-between gap-2 px-3 py-1.5 sm:-top-5 sm:-mx-5 sm:mb-5 sm:px-5 lg:hidden"
    >
      <div class="flex min-w-0 items-center gap-1">
        <NuxtLink
          to="/docs"
          :aria-label="t('documentation.back')"
          :title="t('documentation.back')"
          class="doc-bar-icon-btn"
        >
          <UIcon name="i-lucide-arrow-left" class="size-4" />
        </NuxtLink>
        <button
          type="button"
          data-testid="documentation-mobile-nav-trigger"
          class="doc-bar-pill doc-bar-pill--nav"
          :aria-expanded="navSheetOpen"
          @click="navSheetOpen = true"
        >
          <UIcon name="i-lucide-book-open" class="size-3.5 shrink-0 text-[var(--md-sys-color-primary)]" />
          <span class="truncate">{{ document.categoryTitle }}</span>
          <UIcon name="i-lucide-chevron-down" class="size-3.5 shrink-0 opacity-70" />
        </button>
      </div>

      <button
        v-if="headings.length"
        type="button"
        data-testid="documentation-mobile-toc-trigger"
        class="doc-bar-pill doc-bar-pill--toc"
        :aria-expanded="tocSheetOpen"
        @click="tocSheetOpen = true"
      >
        <UIcon name="i-lucide-list-tree" class="size-3.5 shrink-0 text-[var(--md-sys-color-primary)]" />
        <span class="truncate">{{ activeHeading?.title || t('documentation.toc') }}</span>
        <UIcon name="i-lucide-chevron-down" class="size-3.5 shrink-0 opacity-70" />
      </button>
    </div>

    <div class="grid items-start gap-7 lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_12rem]">
      <!-- Desktop category navigation sidebar -->
      <div class="documentation-sidebar hidden min-w-0 lg:sticky lg:top-0 lg:block">
        <NuxtLink to="/docs" class="inline-flex items-center gap-2 text-sm font-medium text-[var(--md-sys-color-primary)]">
          <UIcon name="i-lucide-arrow-left" class="size-4" />
          {{ t('documentation.back') }}
        </NuxtLink>
        <nav class="mt-6 space-y-1" :aria-label="document.categoryTitle">
          <p class="mb-2.5 px-3 text-xs font-semibold tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
            {{ document.categoryTitle }}
          </p>
          <NuxtLink
            v-for="item in related"
            :key="item.id"
            :to="`/docs/${item.slug}`"
            class="block rounded-xl px-3 py-2.5 text-sm transition-colors"
            :class="item.id === document.id
              ? 'bg-[var(--md-sys-color-secondary-container)] font-medium text-[var(--md-sys-color-on-secondary-container)]'
              : 'text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]'"
            :aria-current="item.id === document.id ? 'page' : undefined"
          >{{ item.title }}</NuxtLink>
          <NuxtLink
            v-if="isDeveloperGuide"
            :to="documentationRoutes.reference"
            data-testid="documentation-sidebar-api-reference"
            class="block rounded-xl px-3 py-2.5 text-sm text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]"
          >{{ t('documentation.apiReference.entryTitle') }}</NuxtLink>
        </nav>
      </div>

      <!-- Main document reading surface: borderless two-zone MD3 tonal split separates header/summary from body without a 1px divider -->
      <article class="min-w-0 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-lowest)]">
        <header class="doc-hero-header px-5 pt-5 pb-5 sm:px-8 sm:pt-7 sm:pb-6">
          <div class="flex items-center justify-between gap-3">
            <div class="doc-meta-line">
              <span class="hidden font-semibold text-[var(--md-sys-color-primary)] lg:inline">{{ document.categoryTitle }}</span>
              <span class="hidden opacity-45 lg:inline" aria-hidden="true">·</span>
              <span>{{ formattedUpdatedAt }}</span>
              <span class="opacity-45" aria-hidden="true">·</span>
              <span>{{ t('documentation.readingTime', { minutes: readingMinutes }) }}</span>
            </div>
            <!-- Medium-viewport (1024-1279px) TOC trigger where left sidebar is visible but right TOC column is hidden -->
            <div v-if="headings.length" class="hidden shrink-0 lg:block xl:hidden">
              <button
                type="button"
                class="doc-bar-pill"
                :aria-expanded="tocSheetOpen"
                @click="tocSheetOpen = true"
              >
                <UIcon name="i-lucide-list-tree" class="size-3.5 shrink-0 text-[var(--md-sys-color-primary)]" />
                <span>{{ t('documentation.toc') }}</span>
                <UIcon name="i-lucide-chevron-down" class="size-3.5 shrink-0 opacity-70" />
              </button>
            </div>
          </div>

          <h1 class="mt-2.5 break-words text-2xl font-bold leading-snug tracking-tight text-[var(--md-sys-color-on-surface)] sm:text-3xl">
            {{ document.title }}
          </h1>

          <p v-if="document.summary" class="mt-2.5 text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)] sm:text-[15px] sm:leading-7">
            {{ document.summary }}
          </p>
        </header>

        <div class="px-5 pt-6 pb-6 sm:px-8 sm:pt-7 sm:pb-8">
          <div ref="body">
            <RichTextContent :html="document.bodyHtml" variant="reading" />
          </div>

          <nav
            v-if="adjacentGuides.prev || adjacentGuides.next"
            :aria-label="t('documentation.guidePagination')"
            class="mt-10 grid gap-3 sm:grid-cols-2"
          >
            <NuxtLink
              v-if="adjacentGuides.prev"
              :to="`/docs/${adjacentGuides.prev.slug}`"
              class="doc-pager-card"
            >
              <span class="inline-flex items-center gap-1 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
                <UIcon name="i-lucide-arrow-left" class="size-3.5" />
                {{ t('documentation.prevGuide') }}
              </span>
              <span class="line-clamp-1 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ adjacentGuides.prev.title }}</span>
            </NuxtLink>
            <span v-else class="hidden sm:block" aria-hidden="true" />

            <NuxtLink
              v-if="adjacentGuides.next"
              :to="`/docs/${adjacentGuides.next.slug}`"
              class="doc-pager-card sm:items-end sm:text-right"
            >
              <span class="inline-flex items-center gap-1 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('documentation.nextGuide') }}
                <UIcon name="i-lucide-arrow-right" class="size-3.5" />
              </span>
              <span class="line-clamp-1 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ adjacentGuides.next.title }}</span>
            </NuxtLink>
          </nav>
        </div>
      </article>

      <!-- Wide-desktop sticky outline with live scroll-spy highlight -->
      <div
        v-if="headings.length"
        data-testid="documentation-outline"
        class="documentation-sidebar sticky top-0 hidden min-w-0 xl:block"
      >
        <p class="mb-3 px-2.5 text-xs font-semibold tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('documentation.toc') }}
        </p>
        <nav class="space-y-1" :aria-label="t('documentation.toc')">
          <a
            v-for="heading in headings"
            :key="heading.id"
            :href="`#${heading.id}`"
            :aria-current="heading.id === activeHeadingId ? 'location' : undefined"
            class="block rounded-xl py-1.5 pr-2.5 text-sm leading-5 transition-colors"
            :class="[
              heading.level === 3 ? 'pl-5 text-[13px]' : 'pl-2.5',
              heading.id === activeHeadingId
                ? 'bg-[var(--md-sys-color-secondary-container)]/75 font-medium text-[var(--md-sys-color-on-secondary-container)]'
                : 'text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)]/60 hover:text-[var(--md-sys-color-on-surface)]'
            ]"
            @click.prevent="scrollToHeading(heading.id)"
          >{{ heading.title }}</a>
        </nav>
      </div>
    </div>

    <!-- Mobile Bottom Sheet: Category & Sibling Document Switcher -->
    <DocumentationMobileSheet
      :open="navSheetOpen"
      :title="document.categoryTitle"
      :subtitle="t('documentation.categoryGuides')"
      icon="i-lucide-book-open"
      :close-label="t('documentation.close')"
      test-id="documentation-mobile-nav-sheet"
      @close="navSheetOpen = false"
    >
      <nav class="space-y-1" :aria-label="document.categoryTitle">
        <NuxtLink
          v-for="item in related"
          :key="item.id"
          :to="`/docs/${item.slug}`"
          :aria-current="item.id === document.id ? 'page' : undefined"
          class="doc-sheet-item"
          :class="item.id === document.id ? 'doc-sheet-item--active' : ''"
          @click="navSheetOpen = false"
        >
          <span class="min-w-0 flex-1 leading-5">{{ item.title }}</span>
          <UIcon
            :name="item.id === document.id ? 'i-lucide-check' : 'i-lucide-chevron-right'"
            class="size-4 shrink-0"
            :class="item.id === document.id ? 'text-[var(--md-sys-color-primary)]' : 'opacity-45'"
          />
        </NuxtLink>
        <NuxtLink
          v-if="isDeveloperGuide"
          :to="documentationRoutes.reference"
          class="doc-sheet-item"
          @click="navSheetOpen = false"
        >
          <span class="min-w-0 flex-1 leading-5">{{ t('documentation.apiReference.entryTitle') }}</span>
          <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 opacity-45" />
        </NuxtLink>
      </nav>
      <div class="mt-3 pt-2">
        <NuxtLink
          to="/docs"
          class="doc-sheet-all-link"
          @click="navSheetOpen = false"
        >
          <UIcon name="i-lucide-layout-grid" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
          <span>{{ t('documentation.allGuides') }}</span>
        </NuxtLink>
      </div>
    </DocumentationMobileSheet>

    <!-- Mobile & Medium-Tablet Bottom Sheet: On-This-Page Table of Contents -->
    <DocumentationMobileSheet
      :open="tocSheetOpen"
      :title="t('documentation.toc')"
      :subtitle="document.title"
      icon="i-lucide-list-tree"
      :close-label="t('documentation.close')"
      test-id="documentation-mobile-toc-sheet"
      @close="tocSheetOpen = false"
    >
      <template #header-actions>
        <button
          v-if="isScrolledDown"
          type="button"
          class="doc-bar-pill text-xs"
          @click="handleBackToTop"
        >
          <UIcon name="i-lucide-arrow-up" class="size-3.5" />
          <span>{{ t('documentation.backToTop') }}</span>
        </button>
      </template>
      <nav class="space-y-1" :aria-label="t('documentation.toc')">
        <a
          v-for="heading in headings"
          :key="heading.id"
          :href="`#${heading.id}`"
          :aria-current="heading.id === activeHeadingId ? 'location' : undefined"
          class="doc-sheet-item"
          :class="[
            heading.level === 3 ? 'doc-sheet-item--sub' : '',
            heading.id === activeHeadingId ? 'doc-sheet-item--active' : ''
          ]"
          @click.prevent="selectHeadingFromSheet(heading.id)"
        >
          <span class="min-w-0 flex-1 leading-5">{{ heading.title }}</span>
          <UIcon
            v-if="heading.id === activeHeadingId"
            name="i-lucide-check"
            class="size-4 shrink-0 text-[var(--md-sys-color-primary)]"
          />
        </a>
      </nav>
    </DocumentationMobileSheet>
  </div>
</template>

<style scoped>
.documentation-mobile-bar {
  background-color: var(--ef-sticky-host-surface, var(--md-sys-color-surface));
  border-bottom: 1px solid rgba(128, 122, 138, 0.16);
  transform: translateZ(0);
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden;
  box-shadow:
    0 -4px 0 2px var(--ef-sticky-host-surface, var(--md-sys-color-surface)),
    -2px 0 0 0 var(--ef-sticky-host-surface, var(--md-sys-color-surface)),
    2px 0 0 0 var(--ef-sticky-host-surface, var(--md-sys-color-surface));
}

.documentation-mobile-bar::before {
  content: '';
  position: absolute;
  inset: -1px 0 0;
  z-index: -1;
  pointer-events: none;
  box-shadow:
    -1.5px 0 var(--ef-sticky-host-surface, var(--md-sys-color-surface)),
    1.5px 0 var(--ef-sticky-host-surface, var(--md-sys-color-surface));
  background: linear-gradient(
    90deg,
    var(--ef-sticky-host-surface, var(--md-sys-color-surface)) 0px,
    var(--ef-sticky-host-surface, var(--md-sys-color-surface)) 3px,
    transparent 12px,
    transparent calc(100% - 12px),
    var(--ef-sticky-host-surface, var(--md-sys-color-surface)) calc(100% - 3px),
    var(--ef-sticky-host-surface, var(--md-sys-color-surface)) 100%
  );
}

@supports (color: color-mix(in srgb, #000, #fff)) and ((backdrop-filter: blur(12px)) or (-webkit-backdrop-filter: blur(12px))) {
  .documentation-mobile-bar {
    background-color: color-mix(in srgb, var(--ef-sticky-host-surface, var(--md-sys-color-surface)) 88%, transparent);
    -webkit-backdrop-filter: blur(14px);
    backdrop-filter: blur(14px);
  }
}

.doc-bar-icon-btn {
  display: inline-flex;
  width: 2.25rem;
  height: 2.25rem;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: var(--md-sys-shape-full);
  color: var(--md-sys-color-primary);
  transition: background-color 160ms var(--md-motion-emphasized);
}

.doc-bar-icon-btn:hover {
  background: var(--md-sys-color-surface-container-high);
}

.doc-bar-pill {
  display: inline-flex;
  min-height: 2.125rem;
  min-width: 0;
  align-items: center;
  gap: 0.375rem;
  border: 0;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-surface-container);
  padding: 0.25rem 0.75rem;
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--md-sys-color-on-surface);
  cursor: pointer;
  transition: background-color 160ms var(--md-motion-emphasized), color 160ms var(--md-motion-emphasized);
}

.doc-bar-pill:hover {
  background: var(--md-sys-color-surface-container-high);
}

.doc-bar-pill--nav {
  max-width: 10.5rem;
}

.doc-bar-pill--toc {
  max-width: 11.5rem;
}

@media (min-width: 640px) {
  .doc-bar-pill--nav {
    max-width: 15rem;
  }
  .doc-bar-pill--toc {
    max-width: 18rem;
  }
}

.doc-sheet-item {
  display: flex;
  min-height: 2.75rem;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  border-radius: var(--md-sys-shape-large);
  padding: 0.5625rem 0.875rem;
  font-size: 0.875rem;
  color: var(--md-sys-color-on-surface);
  text-decoration: none;
  transition: background-color 160ms var(--md-motion-emphasized), color 160ms var(--md-motion-emphasized);
}

.doc-sheet-item:hover {
  background: var(--md-sys-color-surface-container-high);
}

.doc-sheet-item--sub {
  margin-inline-start: 0.875rem;
  min-height: 2.375rem;
  padding-block: 0.4375rem;
  font-size: 0.8125rem;
  color: var(--md-sys-color-on-surface-variant);
}

.doc-sheet-item--active {
  background: var(--md-sys-color-secondary-container);
  font-weight: 600;
  color: var(--md-sys-color-on-secondary-container);
}

.doc-sheet-item--active:hover {
  background: var(--md-sys-color-secondary-container);
}

.doc-sheet-all-link {
  display: flex;
  min-height: 2.625rem;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  border-radius: var(--md-sys-shape-large);
  background: var(--md-sys-color-surface-container-high);
  padding: 0.5rem 1rem;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--md-sys-color-primary);
  text-decoration: none;
  transition: background-color 160ms var(--md-motion-emphasized);
}

.doc-sheet-all-link:hover {
  background: var(--md-sys-color-surface-container-highest);
}

.doc-hero-header {
  background-color: var(--md-sys-color-surface-container-low);
}

@supports (color: color-mix(in srgb, #000, #fff)) {
  .doc-hero-header {
    background-color: color-mix(in srgb, var(--md-sys-color-surface-container-low) 78%, var(--md-sys-color-primary-container) 22%);
  }
}

.doc-meta-line {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.375rem 0.5rem;
  font-size: 0.8125rem;
  line-height: 1.25rem;
  font-variant-numeric: tabular-nums;
  color: var(--md-sys-color-on-surface-variant);
}

.doc-pager-card {
  display: flex;
  flex-direction: column;
  gap: 0.3125rem;
  border-radius: var(--md-sys-shape-large);
  background: var(--md-sys-color-surface-container-low);
  padding: 0.875rem 1.125rem;
  text-decoration: none;
  transition: background-color 160ms var(--md-motion-emphasized);
}

.doc-pager-card:hover {
  background: var(--md-sys-color-surface-container-high);
}

@media (min-width: 64rem) {
  .documentation-sidebar {
    max-height: max(8rem, calc(100dvh - 14rem));
    overflow-y: auto;
    overscroll-behavior-y: contain;
  }
}
</style>
