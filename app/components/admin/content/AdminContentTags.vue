<script setup lang="ts">
/**
 * 作品管理 · 标签与同义词页面视图（`/admin/content/tags`，编辑与管理员共用）：
 * 将全量标签服务端筛选分页（全部 / 含同义词 / 已归并 / 兴趣引导）与「待确认同义词」收拢在同一张 `admin-table-card` 面板中。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../AdminListToolbar.vue'
import StatusBadge from '../../ui/StatusBadge.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import PaginationBar from '../../shared/PaginationBar.vue'
import AdminTagAddAliasDialog from './AdminTagAddAliasDialog.vue'
import AdminTagMergeDialog from './AdminTagMergeDialog.vue'
import { useAdminTagGovernance } from '../../../composables/admin/useAdminTagGovernance'
import type { AdminContentTagFilter } from '../../../features/content/api/tagAdmin'
import { tagPairKeyOf, type ContentTagAliasCandidate } from '../../../features/content/model/tag'

type TagTabKey = 'all' | 'candidates' | 'withAliases' | 'aliased' | 'onboarding'

const TAB_TO_SERVER_FILTER: Record<Exclude<TagTabKey, 'candidates'>, AdminContentTagFilter> = {
  all: 'ALL',
  withAliases: 'WITH_ALIASES',
  aliased: 'ALIASED',
  onboarding: 'ONBOARDING'
}

const { t, te } = useI18n()
const {
  apiBase,
  keyword,
  page,
  pending,
  loadError,
  busyId,
  aliases,
  optionsLoaded,
  optionIds,
  candidates,
  busyPairKey,
  merging,
  mergePending,
  addingAliasFor,
  addAliasPending,
  hasPendingWrite,
  loadTags,
  toggleOption,
  toggleAliases,
  confirmMerge,
  confirmAddAlias,
  approveCandidate,
  dismissCandidate,
  removeAlias,
  search,
  changeFilter
} = useAdminTagGovernance()

const activeTab = ref<TagTabKey>('all')

const tabs = computed<AdminToolbarTab[]>(() => [
  { key: 'all', label: t('admin.contentTags.filters.all') },
  {
    key: 'candidates',
    label: t('admin.contentTags.candidates.title'),
    badge: candidates.value.length > 0 ? candidates.value.length : undefined
  },
  { key: 'withAliases', label: t('admin.contentTags.filters.withAliases') },
  { key: 'aliased', label: t('admin.contentTags.filters.aliased') },
  { key: 'onboarding', label: t('admin.contentTags.filters.onboarding') }
])

const isCandidatesTab = computed(() => activeTab.value === 'candidates')

const filteredCandidates = computed<ContentTagAliasCandidate[]>(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return candidates.value
  return candidates.value.filter(
    item => item.alias.name.toLowerCase().includes(kw) || item.canonical.name.toLowerCase().includes(kw)
  )
})

const tagColumns = computed<AdminTableColumn[]>(() => [
  { key: 'name', label: t('admin.contentTags.columns.name') },
  { key: 'usage', label: t('admin.contentTags.columns.usage'), width: '6.5rem', align: 'right' },
  { key: 'status', label: t('admin.contentTags.columns.status'), width: '12.5rem' },
  { key: 'actions', label: t('admin.contentTags.columns.actions'), width: '19.5rem', align: 'right' }
])

const candidateColumns = computed<AdminTableColumn[]>(() => [
  { key: 'pair', label: t('admin.contentTags.candidates.columns.pair') },
  { key: 'reason', label: t('admin.contentTags.candidates.columns.reason'), width: '15rem' },
  { key: 'actions', label: t('admin.contentTags.columns.actions'), width: '16.5rem', align: 'right' }
])

function reasonLabel(code: string): string {
  const key = `admin.contentTags.candidates.reasons.${code}`
  return te(key) ? t(key) : t('admin.contentTags.candidates.reasons.NAME_SIMILARITY')
}

function switchTab(next: string) {
  if (
    next !== 'all'
    && next !== 'candidates'
    && next !== 'withAliases'
    && next !== 'aliased'
    && next !== 'onboarding'
  ) {
    return
  }
  activeTab.value = next
  if (next !== 'candidates') {
    changeFilter(TAB_TO_SERVER_FILTER[next])
  }
}
</script>

<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div data-testid="admin-content-tags-page" class="space-y-4 pb-8">
    <PageHeader
      icon="i-lucide-tag"
      :title="t('admin.contentTags.title')"
      :description="t('admin.contentTags.description')"
    />

    <div class="admin-table-card">
      <AdminListToolbar
        test-id="admin-content-tags"
        :tabs="tabs"
        :active-key="activeTab"
        :tabs-label="t('admin.contentTags.title')"
        :pending="pending"
        searchable
        :search-value="keyword"
        :search-placeholder="t('admin.contentTags.searchPlaceholder')"
        @update:active-key="switchTab"
        @update:search-value="keyword = $event"
        @search="search"
      />

      <LoadErrorState
        v-if="!isCandidatesTab && loadError && page.items.length === 0"
        compact
        :message="loadError"
        :pending="pending"
        @retry="loadTags(page.page)"
      />

      <DataTable
        v-else-if="isCandidatesTab"
        data-testid="admin-tag-synonym-candidates"
        mobile-card
        :columns="candidateColumns"
        :rows="filteredCandidates"
        :loading="pending && filteredCandidates.length === 0"
        :empty-text="t('admin.contentTags.candidates.empty')"
        :row-key="row => tagPairKeyOf(row.alias.id, row.canonical.id)"
      >
        <template #cell-pair="{ row }">
          <div
            :data-testid="`admin-tag-candidate-${row.alias.id}-${row.canonical.id}`"
            class="flex flex-wrap items-center gap-2 py-0.5 text-sm"
          >
            <span class="inline-flex items-center gap-1.5 rounded-full bg-[var(--md-sys-color-surface-container)] px-3 py-1 font-medium text-[var(--md-sys-color-on-surface)]">
              <span>{{ row.alias.name }}</span>
              <span class="font-mono text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                {{ row.alias.usageCount }}
              </span>
            </span>
            <UIcon name="i-lucide-arrow-right" class="size-3.5 shrink-0 text-[var(--md-sys-color-outline)]" />
            <span class="inline-flex items-center gap-1.5 rounded-full bg-[var(--md-sys-color-secondary-container)] px-3 py-1 font-semibold text-[var(--md-sys-color-on-secondary-container)]">
              <span>{{ row.canonical.name }}</span>
              <span class="font-mono text-xs tabular-nums opacity-80">
                {{ row.canonical.usageCount }}
              </span>
            </span>
          </div>
        </template>

        <template #cell-reason="{ row }">
          <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ reasonLabel(row.reasonCode) }}<template v-if="row.sharedArticles > 0">
              · {{ t('admin.contentTags.candidates.sharedWorks', { count: row.sharedArticles }) }}
            </template>
          </span>
        </template>

        <template #cell-actions="{ row }">
          <div class="tag-compact-actions">
            <md-filled-tonal-button
              class="tag-compact-tonal"
              :data-testid="`admin-tag-candidate-approve-${row.alias.id}-${row.canonical.id}`"
              :disabled="hasPendingWrite || busyPairKey === tagPairKeyOf(row.alias.id, row.canonical.id) || undefined"
              @click="approveCandidate(row.alias.id, row.canonical.id)"
            >
              {{ t('admin.contentTags.candidates.approve') }}
            </md-filled-tonal-button>
            <md-text-button
              :data-testid="`admin-tag-candidate-swap-${row.alias.id}-${row.canonical.id}`"
              :disabled="hasPendingWrite || busyPairKey === tagPairKeyOf(row.alias.id, row.canonical.id) || undefined"
              @click="approveCandidate(row.canonical.id, row.alias.id)"
            >
              {{ t('admin.contentTags.candidates.swapAndApprove') }}
            </md-text-button>
            <md-text-button
              :data-testid="`admin-tag-candidate-dismiss-${row.alias.id}-${row.canonical.id}`"
              :disabled="hasPendingWrite || busyPairKey === tagPairKeyOf(row.alias.id, row.canonical.id) || undefined"
              @click="dismissCandidate(row.alias.id, row.canonical.id, row.alias.name, row.canonical.name)"
            >
              {{ t('admin.contentTags.candidates.dismiss') }}
            </md-text-button>
          </div>
        </template>
      </DataTable>

      <DataTable
        v-else
        :columns="tagColumns"
        :rows="page.items"
        :loading="pending && page.items.length === 0"
        :refreshing="pending && page.items.length > 0"
        :empty-text="t('admin.contentTags.empty')"
      >
        <template #cell-name="{ row }">
          <div class="min-w-0 py-0.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="truncate font-semibold text-[var(--md-sys-color-on-surface)]">
                {{ row.name }}
              </span>
              <StatusBadge
                v-if="optionIds.has(row.id)"
                size="sm"
                tone="info"
                :label="t('admin.contentTags.inOnboarding')"
              />
            </div>
            <p
              v-if="aliases[row.id]"
              class="m-0 mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]"
            >
              {{ aliases[row.id]!.map(alias => alias.name).join(t('admin.contentTags.aliasSeparator')) || t('admin.contentTags.noAliases') }}
            </p>
          </div>
        </template>

        <template #cell-usage="{ row }">
          <span class="font-mono text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
            {{ row.usageCount }}
          </span>
        </template>

        <template #cell-status="{ row }">
          <StatusBadge
            v-if="row.canonical"
            size="sm"
            tone="neutral"
            :label="t('admin.contentTags.aliasOf', { name: row.canonical.name })"
          />
          <md-text-button
            v-else-if="row.aliasCount > 0"
            class="tag-alias-trigger"
            :data-testid="`admin-content-tag-aliases-${row.id}`"
            :disabled="busyId === row.id || undefined"
            @click="toggleAliases(row)"
          >
            {{ t('admin.contentTags.aliasCount', { count: row.aliasCount }) }}
          </md-text-button>
          <span v-else class="text-xs text-[var(--md-sys-color-outline)]">—</span>
        </template>

        <template #cell-actions="{ row }">
          <div class="tag-compact-actions">
            <template v-if="row.canonical">
              <md-text-button
                :data-testid="`admin-content-tag-unalias-${row.id}`"
                :disabled="busyId === row.id || hasPendingWrite || undefined"
                @click="removeAlias(row)"
              >
                {{ t('admin.contentTags.removeAlias') }}
              </md-text-button>
            </template>
            <template v-else>
              <md-text-button
                :data-testid="`admin-content-tag-add-alias-${row.id}`"
                :disabled="busyId === row.id || hasPendingWrite || undefined"
                @click="addingAliasFor = row"
              >
                {{ t('admin.contentTags.addAlias') }}
              </md-text-button>
              <md-text-button
                :data-testid="`admin-content-tag-option-${row.id}`"
                :disabled="!optionsLoaded || hasPendingWrite || undefined"
                @click="toggleOption(row)"
              >
                {{ optionIds.has(row.id) ? t('admin.contentTags.options.leave') : t('admin.contentTags.options.join') }}
              </md-text-button>
              <md-text-button
                :data-testid="`admin-content-tag-merge-${row.id}`"
                :disabled="busyId === row.id || hasPendingWrite || undefined"
                @click="merging = row"
              >
                {{ t('admin.contentTags.mergeInto') }}
              </md-text-button>
            </template>
          </div>
        </template>
      </DataTable>

      <PaginationBar
        v-if="!isCandidatesTab && page.totalPages > 1"
        :current="page.page"
        :total-pages="page.totalPages"
        :total-elements="page.totalElements"
        :disabled="pending"
        @change="loadTags"
      />
    </div>

    <AdminTagMergeDialog
      :source="merging"
      :api-base="apiBase"
      :merging="mergePending"
      @close="!mergePending && (merging = null)"
      @confirm="confirmMerge"
    />

    <AdminTagAddAliasDialog
      :target="addingAliasFor"
      :submitting="addAliasPending"
      @close="!addAliasPending && (addingAliasFor = null)"
      @confirm="confirmAddAlias"
    />
  </div>
</template>

<style scoped>
.tag-compact-actions {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  white-space: nowrap;
  --md-text-button-container-height: 32px;
  --md-text-button-leading-space: 10px;
  --md-text-button-trailing-space: 10px;
}

.tag-compact-tonal {
  --md-filled-tonal-button-container-height: 32px;
  --md-filled-tonal-button-leading-space: 12px;
  --md-filled-tonal-button-trailing-space: 12px;
}

.tag-alias-trigger {
  --md-text-button-container-height: 30px;
  --md-text-button-leading-space: 10px;
  --md-text-button-trailing-space: 10px;
}
</style>
