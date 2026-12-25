<script setup lang="ts">
/**
 * 系统设置中心总览面板：按五大职能域组织全部 15 个配置分组，
 * 支持跨分组标题、说明及底层配置字段标签的即时检索定位。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import EmptyState from '../../ui/EmptyState.vue'
import SearchField from '../../ui/SearchField.vue'
import {
  adminSettingsCategoriesFor,
  fieldsForAdminSettingsEntry,
  type AdminSettingsEntry
} from '../../../config/adminSettingsCatalog'
import { useAuthSession } from '../../../composables/auth/useAuthSession'

const { t } = useI18n()
const { isAdministrator } = useAuthSession()
const keyword = ref('')

interface SearchableEntry {
  entry: AdminSettingsEntry
  matchedFields: string[]
}

function matchEntry(entry: AdminSettingsEntry, query: string): SearchableEntry | null {
  if (!query) return { entry, matchedFields: [] }
  const directHit = [
    entry.id,
    entry.configKey,
    t(entry.labelKey),
    t(entry.descriptionKey)
  ].some(text => text.toLowerCase().includes(query))

  const matchedFields: string[] = []
  for (const field of fieldsForAdminSettingsEntry(entry)) {
    const label = t(`admin.system.fields.${entry.configKey}.${field.key}`)
    const help = field.hasHelp ? t(`admin.system.help.${entry.configKey}.${field.key}`) : ''
    if (
      field.key.toLowerCase().includes(query)
      || label.toLowerCase().includes(query)
      || help.toLowerCase().includes(query)
    ) {
      matchedFields.push(label)
    }
  }

  if (!directHit && matchedFields.length === 0) return null
  return { entry, matchedFields: matchedFields.slice(0, 3) }
}

const categorizedResults = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  return adminSettingsCategoriesFor(isAdministrator.value)
    .map(group => ({
      category: group.category,
      items: group.entries
        .map(entry => matchEntry(entry, query))
        .filter((item): item is SearchableEntry => item !== null)
    }))
    .filter(group => group.items.length > 0)
})

const totalMatchedCount = computed(() =>
  categorizedResults.value.reduce((sum, group) => sum + group.items.length, 0)
)

const operationalShortcuts = [
  { key: 'growth', to: '/admin/operations/growth', icon: 'i-lucide-medal' },
  { key: 'passPlans', to: '/admin/operations/pass-plans', icon: 'i-lucide-badge-check' },
  { key: 'decorations', to: '/admin/operations/decorations', icon: 'i-lucide-sparkles' },
  { key: 'curation', to: '/admin/operations/curation', icon: 'i-lucide-star' },
  { key: 'documents', to: '/admin/content/documents', icon: 'i-lucide-book-open' }
] as const
</script>

<template>
  <section data-testid="admin-system-overview" class="space-y-5 pb-8">
    <PageHeader
      icon="i-lucide-settings"
      :title="t('admin.system.title')"
      :description="t('admin.system.subtitle')"
    >
      <template v-if="isAdministrator" #actions>
        <div class="flex w-full items-center gap-2.5 sm:w-auto">
          <SearchField
            v-model="keyword"
            test-id="admin-system-search"
            :placeholder="t('admin.system.searchPlaceholder')"
            class="w-full sm:w-72"
          />
          <span class="hidden rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2.5 py-1 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] sm:inline-flex">
            {{ t('admin.system.entryCount', { count: totalMatchedCount }) }}
          </span>
        </div>
      </template>
    </PageHeader>

    <EmptyState
      v-if="!categorizedResults.length"
      plain
      icon="i-lucide-search-x"
      :message="t('admin.system.searchEmpty')"
    />

    <div v-else class="space-y-6">
      <section
        v-for="group in categorizedResults"
        :key="group.category.key"
        :data-testid="`admin-system-category-${group.category.key}`"
        class="space-y-3"
      >
        <header class="flex items-center gap-2 px-0.5">
          <span class="grid size-6 place-items-center rounded-md bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
            <UIcon :name="group.category.icon" class="size-3.5" />
          </span>
          <h2 class="text-sm font-bold tracking-wide text-[var(--md-sys-color-on-surface)]">
            {{ t(group.category.labelKey) }}
          </h2>
          <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            ({{ group.items.length }})
          </span>
        </header>

        <div class="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          <NuxtLink
            v-for="{ entry, matchedFields } in group.items"
            :key="entry.id"
            :to="entry.route"
            :data-testid="`admin-system-card-${entry.id}`"
            class="admin-surface-card group flex flex-col justify-between p-4 no-underline transition-colors hover:bg-[var(--md-sys-color-surface-container)]"
          >
            <div>
              <div class="flex items-center justify-between gap-2">
                <span class="grid size-9 place-items-center rounded-xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
                  <UIcon :name="entry.icon" class="size-4.5" />
                </span>
                <UIcon
                  name="i-lucide-arrow-up-right"
                  class="size-4 text-[var(--md-sys-color-on-surface-variant)] opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--md-sys-color-primary)] group-hover:opacity-100"
                />
              </div>
              <h3 class="mt-3 text-sm font-bold text-[var(--md-sys-color-on-surface)] group-hover:text-[var(--md-sys-color-primary)]">
                {{ t(entry.labelKey) }}
              </h3>
              <p class="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
                {{ t(entry.descriptionKey) }}
              </p>
            </div>

            <div v-if="matchedFields.length" class="mt-3 flex flex-wrap gap-1 pt-1">
              <span
                v-for="fieldName in matchedFields"
                :key="fieldName"
                class="inline-flex items-center rounded-md bg-[var(--md-sys-color-secondary-container)] px-2 py-0.5 text-[11px] font-medium text-[var(--md-sys-color-on-secondary-container)]"
              >
                {{ fieldName }}
              </span>
            </div>
          </NuxtLink>
        </div>
      </section>

      <section
        v-if="isAdministrator && !keyword.trim()"
        data-testid="admin-system-shortcuts"
        class="space-y-3 border-t border-[var(--md-sys-color-outline-variant)]/40 pt-5"
      >
        <header class="flex items-center gap-2 px-0.5">
          <span class="grid size-6 place-items-center rounded-md bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)]">
            <UIcon name="i-lucide-compass" class="size-3.5" />
          </span>
          <div>
            <h2 class="text-sm font-bold tracking-wide text-[var(--md-sys-color-on-surface)]">
              {{ t('admin.system.shortcuts.title') }}
            </h2>
            <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('admin.system.shortcuts.subtitle') }}
            </p>
          </div>
        </header>

        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <NuxtLink
            v-for="item in operationalShortcuts"
            :key="item.key"
            :to="item.to"
            :data-testid="`admin-system-shortcut-${item.key}`"
            class="admin-surface-card group flex items-center gap-3 p-3.5 no-underline transition-colors hover:bg-[var(--md-sys-color-surface-container)]"
          >
            <span class="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
              <UIcon :name="item.icon" class="size-4" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-xs font-bold text-[var(--md-sys-color-on-surface)] group-hover:text-[var(--md-sys-color-primary)]">
                {{ t(`admin.system.shortcuts.items.${item.key}.title`) }}
              </span>
              <span class="mt-0.5 block truncate text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                {{ t(`admin.system.shortcuts.items.${item.key}.desc`) }}
              </span>
            </span>
          </NuxtLink>
        </div>
      </section>
    </div>
  </section>
</template>
