<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useViewportPinnedBar } from '../../composables/ui/useViewportPinnedBar'
import { documentationRoutes } from '../../config/documentation'
import type { DocumentSummary } from '../../features/content/model/documentation'
import type {
  OpenApiAccessKind,
  OpenApiHttpMethod,
  OpenApiReferenceCatalog
} from '../../features/content/model/openApiReference'
import EmptyState from '../ui/EmptyState.vue'
import DocumentationMobileSheet from './DocumentationMobileSheet.vue'
import OpenApiEndpointCard from './OpenApiEndpointCard.vue'

const props = defineProps<{
  catalog: OpenApiReferenceCatalog
  guides: DocumentSummary[]
}>()

const { t } = useI18n()
const feedback = useFeedback()

const METHODS: readonly OpenApiHttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
const ACCESS_FILTERS: readonly OpenApiAccessKind[] = ['PUBLIC', 'USER', 'MERCHANT', 'PROTOCOL']

const keyword = ref('')
const selectedDomain = ref('')
const selectedMethod = ref<OpenApiHttpMethod | ''>('')
const selectedAccess = ref<OpenApiAccessKind | ''>('')
const domainSheetOpen = ref(false)
const explorerRoot = ref<HTMLElement | null>(null)
const mobileBarRef = ref<HTMLElement | null>(null)
const mobileBarSpacerRef = ref<HTMLElement | null>(null)

const {
  isPinned: mobileBarPinned,
  pinnedStyle: mobileBarPinnedStyle,
  spacerStyle: mobileBarSpacerStyle
} = useViewportPinnedBar(mobileBarRef, mobileBarSpacerRef, {
  fullBleed: true,
  pinAtRest: true,
  maxWidthPx: 1023
})

const selectedDomainItem = computed(() =>
  props.catalog.domains.find(domain => domain.key === selectedDomain.value) ?? null
)

function selectDomainFromSheet(domainKey: string) {
  selectedDomain.value = domainKey
  domainSheetOpen.value = false
  if (typeof window === 'undefined') return
  const scroller = explorerRoot.value?.closest<HTMLElement>('.app-content')
  if (scroller && scroller.scrollTop > 220) {
    scroller.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

const normalizedKeyword = computed(() => keyword.value.trim().toLowerCase())

const hasActiveFilter = computed(() => Boolean(
  normalizedKeyword.value || selectedDomain.value || selectedMethod.value || selectedAccess.value
))

function matchesWithoutDomain(endpoint: OpenApiReferenceCatalog['domains'][number]['endpoints'][number]): boolean {
  if (selectedMethod.value && endpoint.method !== selectedMethod.value) return false
  if (selectedAccess.value && endpoint.access !== selectedAccess.value) return false
  if (normalizedKeyword.value && !endpoint.searchIndex.includes(normalizedKeyword.value)) return false
  return true
}

const domainCounts = computed(() => {
  const counts: Record<string, number> = {}
  for (const domain of props.catalog.domains) {
    counts[domain.key] = domain.endpoints.filter(matchesWithoutDomain).length
  }
  return counts
})

const filteredDomains = computed(() => props.catalog.domains
  .filter(domain => !selectedDomain.value || domain.key === selectedDomain.value)
  .map(domain => ({
    ...domain,
    endpoints: domain.endpoints.filter(matchesWithoutDomain)
  }))
  .filter(domain => domain.endpoints.length > 0))

const matchedEndpointCount = computed(() =>
  filteredDomains.value.reduce((sum, domain) => sum + domain.endpoints.length, 0)
)

function resetFilters() {
  keyword.value = ''
  selectedDomain.value = ''
  selectedMethod.value = ''
  selectedAccess.value = ''
}

async function copySpecUrl() {
  if (typeof window === 'undefined' || !navigator.clipboard) return
  const specUrl = new URL('/api/v1/openapi.json', window.location.origin).toString()
  await navigator.clipboard.writeText(specUrl)
  feedback.success(t('documentation.apiReference.specUrlCopied'))
}
</script>

<template>
  <div
    ref="explorerRoot"
    data-testid="openapi-reference-explorer"
    class="mx-auto max-w-7xl pb-3 max-lg:-mx-4 max-lg:-mt-4 max-lg:px-4 sm:max-lg:-mx-5 sm:max-lg:-mt-5 sm:max-lg:px-5 lg:py-3"
  >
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
      data-testid="openapi-mobile-bar"
      :data-viewport-pinned="mobileBarPinned ? 'true' : undefined"
      :data-viewport-pinned-bleed="mobileBarPinned ? 'true' : undefined"
      :style="mobileBarPinnedStyle"
      class="openapi-mobile-bar sticky -top-4 z-20 -mx-4 mb-4 flex min-h-13 items-center justify-between gap-2 px-3 py-1.5 sm:-top-5 sm:-mx-5 sm:mb-5 sm:px-5 lg:hidden"
    >
      <div class="flex min-w-0 items-center gap-1">
        <NuxtLink
          to="/docs"
          :aria-label="t('documentation.back')"
          :title="t('documentation.back')"
          class="openapi-bar-icon-btn"
        >
          <UIcon name="i-lucide-arrow-left" class="size-4" />
        </NuxtLink>
        <button
          type="button"
          data-testid="openapi-mobile-domain-trigger"
          class="openapi-bar-pill"
          :aria-expanded="domainSheetOpen"
          @click="domainSheetOpen = true"
        >
          <UIcon name="i-lucide-layers" class="size-3.5 shrink-0 text-[var(--md-sys-color-primary)]" />
          <span class="truncate">{{ selectedDomainItem?.title || t('documentation.apiReference.allDomains') }}</span>
          <span class="shrink-0 text-xs tabular-nums opacity-70">({{ matchedEndpointCount }})</span>
          <UIcon name="i-lucide-chevron-down" class="size-3.5 shrink-0 opacity-70" />
        </button>
      </div>

      <button
        v-if="hasActiveFilter"
        type="button"
        class="openapi-bar-pill shrink-0 text-[var(--md-sys-color-primary)]"
        @click="resetFilters"
      >
        <UIcon name="i-lucide-rotate-ccw" class="size-3.5 shrink-0" />
        <span>{{ t('documentation.apiReference.clearFilters') }}</span>
      </button>
    </div>

    <div class="grid items-start gap-7 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <div class="openapi-sidebar hidden min-w-0 lg:sticky lg:top-0 lg:block">
        <NuxtLink to="/docs" class="inline-flex items-center gap-2 text-sm font-medium text-[var(--md-sys-color-primary)]">
          <UIcon name="i-lucide-arrow-left" class="size-4" />
          {{ t('documentation.back') }}
        </NuxtLink>

        <!-- Desktop sidebar navigation -->
        <div class="mt-6 space-y-6">
          <nav v-if="guides.length" class="space-y-1" :aria-label="t('documentation.apiReference.guidesHeading')">
            <p class="mb-2.5 px-3 text-xs font-semibold tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('documentation.apiReference.guidesHeading') }}
            </p>
            <NuxtLink
              v-for="guide in guides"
              :key="guide.id"
              :to="`/docs/${guide.slug}`"
              class="block rounded-xl px-3 py-2 text-sm text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]"
            >{{ guide.title }}</NuxtLink>
            <NuxtLink
              :to="documentationRoutes.reference"
              aria-current="page"
              class="block rounded-xl bg-[var(--md-sys-color-secondary-container)] px-3 py-2 text-sm font-medium text-[var(--md-sys-color-on-secondary-container)]"
            >{{ t('documentation.apiReference.entryTitle') }}</NuxtLink>
          </nav>

          <nav class="space-y-1" :aria-label="t('documentation.apiReference.domainsHeading')">
            <p class="mb-2.5 px-3 text-xs font-semibold tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('documentation.apiReference.domainsHeading') }}
            </p>
            <button
              type="button"
              data-testid="openapi-domain-all"
              class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors"
              :class="!selectedDomain ? 'bg-[var(--md-sys-color-primary-container)] font-medium text-[var(--md-sys-color-on-primary-container)]' : 'text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]'"
              @click="selectedDomain = ''"
            >
              <span>{{ t('documentation.apiReference.allDomains') }}</span>
              <span class="rounded-full bg-[var(--md-sys-color-surface-container-lowest)] px-2 py-0.5 text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                {{ catalog.totalEndpoints }}
              </span>
            </button>
            <button
              v-for="domain in catalog.domains"
              :key="domain.key"
              type="button"
              :data-testid="`openapi-domain-${domain.key}`"
              class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors"
              :class="selectedDomain === domain.key ? 'bg-[var(--md-sys-color-primary-container)] font-medium text-[var(--md-sys-color-on-primary-container)]' : 'text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]'"
              @click="selectedDomain = selectedDomain === domain.key ? '' : domain.key"
            >
              <span class="truncate">{{ domain.title }}</span>
              <span class="shrink-0 text-xs tabular-nums opacity-80">{{ domainCounts[domain.key] ?? 0 }}</span>
            </button>
          </nav>
        </div>
      </div>

      <article class="min-w-0 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-lowest)]">
        <header class="openapi-hero-header space-y-4 px-5 pt-5 pb-5 sm:px-8 sm:pt-7 sm:pb-6">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <span class="inline-flex items-center gap-1.5 rounded-full bg-[var(--md-sys-color-primary-container)] px-3 py-1 text-xs font-semibold text-[var(--md-sys-color-on-primary-container)]">
                {{ t('documentation.apiReference.specBadge', { openapi: catalog.openapiVersion, version: catalog.apiVersion }) }}
              </span>
              <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ hasActiveFilter
                  ? t('documentation.apiReference.filteredStats', { matched: matchedEndpointCount, total: catalog.totalEndpoints })
                  : t('documentation.apiReference.stats', { domains: catalog.domains.length, endpoints: catalog.totalEndpoints }) }}
              </span>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="openapi-copy-spec-url"
                class="ui-action ui-action--tonal text-xs"
                @click="copySpecUrl"
              >
                <UIcon name="i-lucide-link" class="size-4" />
                {{ t('documentation.apiReference.copySpecUrl') }}
              </button>
              <a
                href="/api/v1/openapi.json"
                download="euframe-openapi-v1.json"
                target="_blank"
                rel="noopener noreferrer"
                data-testid="openapi-download-json"
                class="ui-action ui-action--filled text-xs no-underline"
              >
                <UIcon name="i-lucide-download" class="size-4" />
                {{ t('documentation.apiReference.downloadJson') }}
              </a>
            </div>
          </div>

          <div class="space-y-2">
            <h1 class="break-words text-2xl font-bold leading-snug sm:text-3xl">
              {{ t('documentation.apiReference.title') }}
            </h1>
            <p class="text-sm leading-6 text-[var(--md-sys-color-on-surface-variant)]">
              {{ catalog.description || t('documentation.apiReference.subtitle') }}
            </p>
          </div>
        </header>

        <div class="space-y-6 px-5 pt-6 pb-6 sm:px-8 sm:pt-7 sm:pb-8">
          <!-- Search & Filter Bar -->
          <div class="space-y-2.5">
            <div class="relative">
              <UIcon name="i-lucide-search" class="pointer-events-none absolute left-4 top-3 size-5 text-[var(--md-sys-color-on-surface-variant)]" />
              <input
                v-model="keyword"
                data-testid="openapi-search-input"
                type="search"
                maxlength="120"
                :aria-label="t('documentation.apiReference.searchPlaceholder')"
                :placeholder="t('documentation.apiReference.searchPlaceholder')"
                class="h-11 w-full rounded-full border-0 bg-[var(--md-sys-color-surface-container)] pl-11 pr-4 text-sm outline-none transition-shadow focus:ring-2 focus:ring-[var(--md-sys-color-primary)]"
              >
            </div>

            <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div class="openapi-chip-rail" role="group" :aria-label="t('documentation.apiReference.methodAll')">
                <button
                  type="button"
                  class="openapi-chip"
                  :aria-pressed="!selectedMethod"
                  @click="selectedMethod = ''"
                >
                  {{ t('documentation.apiReference.methodAll') }}
                </button>
                <button
                  v-for="method in METHODS"
                  :key="method"
                  type="button"
                  :data-testid="`openapi-filter-method-${method}`"
                  class="openapi-chip font-mono"
                  :aria-pressed="selectedMethod === method"
                  @click="selectedMethod = selectedMethod === method ? '' : method"
                >
                  {{ method }}
                </button>
              </div>

              <div class="openapi-chip-rail" role="group" :aria-label="t('documentation.apiReference.accessLabel')">
                <button
                  type="button"
                  class="openapi-chip"
                  :aria-pressed="!selectedAccess"
                  @click="selectedAccess = ''"
                >
                  {{ t('documentation.apiReference.accessAll') }}
                </button>
                <button
                  v-for="access in ACCESS_FILTERS"
                  :key="access"
                  type="button"
                  :data-testid="`openapi-filter-access-${access}`"
                  class="openapi-chip"
                  :aria-pressed="selectedAccess === access"
                  @click="selectedAccess = selectedAccess === access ? '' : access"
                >
                  {{ t(`documentation.apiReference.access.${access}`) }}
                </button>
              </div>
            </div>
          </div>

          <p class="rounded-2xl bg-[var(--md-sys-color-surface-container-low)] px-4 py-3 text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('documentation.apiReference.problemNote') }}
          </p>

          <!-- Domain Sections -->
          <div v-if="!filteredDomains.length" class="py-6">
            <EmptyState plain icon="i-lucide-search-x" :message="t('documentation.apiReference.noMatches')">
              <template #actions>
                <button type="button" class="ui-action ui-action--tonal" @click="resetFilters">
                  {{ t('documentation.apiReference.clearFilters') }}
                </button>
              </template>
            </EmptyState>
          </div>

          <div v-else class="space-y-9">
            <section
              v-for="domain in filteredDomains"
              :id="`domain-${domain.key}`"
              :key="domain.key"
              :data-testid="`openapi-section-${domain.key}`"
              class="space-y-3 scroll-mt-6"
            >
              <div class="space-y-1">
                <div class="flex items-center gap-2.5">
                  <h2 class="text-xl font-bold">
                    {{ domain.title }}
                  </h2>
                  <span class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2.5 py-0.5 text-xs font-medium tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                    {{ domain.endpoints.length }}
                  </span>
                </div>
                <p v-if="domain.description" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
                  {{ domain.description }}
                </p>
              </div>

              <div class="space-y-2.5">
                <OpenApiEndpointCard
                  v-for="endpoint in domain.endpoints"
                  :key="endpoint.id"
                  :endpoint="endpoint"
                  :schemas="catalog.schemas"
                />
              </div>
            </section>
          </div>
        </div>
      </article>
    </div>

    <!-- Mobile Bottom Sheet: API Domains & Developer Guides -->
    <DocumentationMobileSheet
      :open="domainSheetOpen"
      :title="t('documentation.apiReference.domainsHeading')"
      :subtitle="t('documentation.apiReference.title')"
      icon="i-lucide-layers"
      :close-label="t('documentation.close')"
      test-id="openapi-mobile-domain-sheet"
      @close="domainSheetOpen = false"
    >
      <div class="space-y-4">
        <nav class="space-y-1" :aria-label="t('documentation.apiReference.domainsHeading')">
          <button
            type="button"
            :data-active="!selectedDomain ? 'true' : undefined"
            class="openapi-sheet-item w-full text-left"
            :class="!selectedDomain ? 'openapi-sheet-item--active' : ''"
            @click="selectDomainFromSheet('')"
          >
            <span class="min-w-0 flex-1 truncate">{{ t('documentation.apiReference.allDomains') }}</span>
            <span class="shrink-0 text-xs tabular-nums opacity-80">{{ catalog.totalEndpoints }}</span>
          </button>
          <button
            v-for="domain in catalog.domains"
            :key="domain.key"
            type="button"
            :data-active="selectedDomain === domain.key ? 'true' : undefined"
            class="openapi-sheet-item w-full text-left"
            :class="selectedDomain === domain.key ? 'openapi-sheet-item--active' : ''"
            @click="selectDomainFromSheet(domain.key)"
          >
            <span class="min-w-0 flex-1 truncate">{{ domain.title }}</span>
            <span class="shrink-0 text-xs tabular-nums opacity-80">{{ domainCounts[domain.key] ?? 0 }}</span>
          </button>
        </nav>

        <nav v-if="guides.length" class="space-y-1 border-t border-[var(--md-sys-color-outline-variant)]/40 pt-3" :aria-label="t('documentation.apiReference.guidesHeading')">
          <p class="px-3 pb-1 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('documentation.apiReference.guidesHeading') }}
          </p>
          <NuxtLink
            v-for="guide in guides"
            :key="guide.id"
            :to="`/docs/${guide.slug}`"
            class="openapi-sheet-item"
            @click="domainSheetOpen = false"
          >
            <span class="min-w-0 flex-1 leading-5">{{ guide.title }}</span>
            <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 opacity-45" />
          </NuxtLink>
        </nav>
      </div>
    </DocumentationMobileSheet>
  </div>
</template>

<style scoped>
.openapi-hero-header {
  background-color: var(--md-sys-color-surface-container-low);
}

@supports (color: color-mix(in srgb, #000, #fff)) {
  .openapi-hero-header {
    background-color: color-mix(in srgb, var(--md-sys-color-surface-container-low) 78%, var(--md-sys-color-primary-container) 22%);
  }
}

.openapi-mobile-bar {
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

.openapi-mobile-bar::before {
  content: '';
  position: absolute;
  inset: -1px 0;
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
  .openapi-mobile-bar {
    background-color: color-mix(in srgb, var(--ef-sticky-host-surface, var(--md-sys-color-surface)) 88%, transparent);
    -webkit-backdrop-filter: blur(14px);
    backdrop-filter: blur(14px);
  }
}

.openapi-bar-icon-btn {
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

.openapi-bar-icon-btn:hover {
  background: var(--md-sys-color-surface-container-high);
}

.openapi-bar-pill {
  display: inline-flex;
  min-height: 2.125rem;
  min-width: 0;
  max-width: 14rem;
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
  transition: background-color 160ms var(--md-motion-emphasized);
}

.openapi-bar-pill:hover {
  background: var(--md-sys-color-surface-container-high);
}

.openapi-sheet-item {
  display: flex;
  min-height: 2.625rem;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  border: 0;
  border-radius: var(--md-sys-shape-large);
  background: transparent;
  padding: 0.5rem 0.875rem;
  font-size: 0.875rem;
  color: var(--md-sys-color-on-surface);
  text-decoration: none;
  cursor: pointer;
  transition: background-color 160ms var(--md-motion-emphasized);
}

.openapi-sheet-item:hover {
  background: var(--md-sys-color-surface-container-high);
}

.openapi-sheet-item--active {
  background: var(--md-sys-color-secondary-container);
  font-weight: 600;
  color: var(--md-sys-color-on-secondary-container);
}

.openapi-chip-rail {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  overflow-x: auto;
  scrollbar-width: none;
}

.openapi-chip-rail::-webkit-scrollbar {
  display: none;
}

@media (min-width: 640px) {
  .openapi-chip-rail {
    flex-wrap: wrap;
    overflow-x: visible;
  }
}

@media (min-width: 64rem) {
  .openapi-sidebar {
    max-height: max(12rem, calc(100dvh - 8rem));
    overflow-y: auto;
    overscroll-behavior-y: contain;
  }
}

.openapi-chip {
  min-height: 2rem;
  flex-shrink: 0;
  white-space: nowrap;
  border: 0;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-surface-container);
  padding: 0.25rem 0.8125rem;
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--md-sys-color-on-surface-variant);
  cursor: pointer;
  transition: background-color 160ms var(--md-motion-emphasized), color 160ms var(--md-motion-emphasized);
}

.openapi-chip:hover {
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface);
}

.openapi-chip[aria-pressed='true'] {
  background: var(--md-sys-color-secondary-container);
  font-weight: 600;
  color: var(--md-sys-color-on-secondary-container);
}
</style>
