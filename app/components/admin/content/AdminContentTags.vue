<script setup lang="ts">
/**
 * 管理端·标签治理：按用量看标签，把同义词并到规范标签上；顺带维护兴趣引导的选项。
 *
 * 同一个角色常有好几种写法（「暮光闪闪」「紫悦」「TS」……），各自互不相认：推荐画像被拆碎、
 * 按标签找作品会漏。合并做法同 Stack Overflow 的 tag synonyms：挂着同义词的作品当场改挂规范标签，
 * 以后谁再填同义词，写入时自动换成规范标签。取消同义词只停止替换，已改挂的作品不改回去。
 *
 * 兴趣引导的选项也是从标签里挑的，所以放在同一页：表格每一行都能加入 / 移出引导，上方一块调顺序。
 */
import { computed, onMounted, ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../../content/common/PageHeader.vue'
import AdminSearchField from '../AdminSearchField.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import Pagination from '../Pagination.vue'
import AdminInterestOptionsEditor from './AdminInterestOptionsEditor.vue'
import AdminTagMergeDialog from './AdminTagMergeDialog.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { ApiError } from '../../../services/http'
import {
  aliasContentTag,
  fetchAdminContentTags,
  fetchContentTagAliases,
  removeContentTagAlias
} from '../../../features/content/api/content-tag-admin'
import {
  fetchInterestOptions,
  MAX_INTEREST_OPTIONS,
  saveInterestOptions
} from '../../../features/recommendation/api/interest-option-admin'
import type { AdminContentTag, AdminContentTagPage, ContentTagRef } from '../../../features/content/model/content-tag'

const PAGE_SIZE = 20

const { t } = useI18n()
const feedback = useFeedback()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined

const keyword = ref('')
const page = ref<AdminContentTagPage>({ items: [], page: 1, totalPages: 0, totalElements: 0 })
const pending = ref(false)
/** 正在处置的标签 id：只禁用那一行，不锁整张表 */
const busyId = ref<string | null>(null)
/** 展开看过同义词的规范标签 → 它的同义词 */
const aliases = ref<Record<string, ContentTagRef[]>>({})

const options = ref<ContentTagRef[]>([])
const savingOptions = ref(false)
const optionIds = computed(() => new Set(options.value.map(option => option.id)))

const merging = ref<AdminContentTag | null>(null)
const mergePending = ref(false)

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'name', label: t('admin.contentTags.columns.name') },
  { key: 'usage', label: t('admin.contentTags.columns.usage'), width: '7rem', align: 'right' },
  { key: 'status', label: t('admin.contentTags.columns.status'), width: '14rem' },
  { key: 'actions', label: t('admin.contentTags.columns.actions'), width: '16rem', align: 'right' }
])

function handleError(error: unknown) {
  // 页面已用 toast 展示，置 silent 阻止全局 http-errors 插件再弹一次
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

async function loadTags(target = page.value.page) {
  pending.value = true
  try {
    page.value = await fetchAdminContentTags({ keyword: keyword.value, page: target, size: PAGE_SIZE }, { apiBase })
    aliases.value = {}
  } catch (error) {
    handleError(error)
  } finally {
    pending.value = false
  }
}

async function loadOptions() {
  try {
    options.value = await fetchInterestOptions({ apiBase })
  } catch (error) {
    handleError(error)
  }
}

async function saveOptions(next: ContentTagRef[]) {
  if (savingOptions.value) return
  const previous = options.value
  savingOptions.value = true
  options.value = next
  try {
    options.value = await saveInterestOptions(next.map(option => option.id), { apiBase })
  } catch (error) {
    options.value = previous
    handleError(error)
  } finally {
    savingOptions.value = false
  }
}

function toggleOption(tag: AdminContentTag) {
  if (optionIds.value.has(tag.id)) {
    void saveOptions(options.value.filter(option => option.id !== tag.id))
  } else if (options.value.length < MAX_INTEREST_OPTIONS) {
    void saveOptions([...options.value, { id: tag.id, name: tag.name }])
  } else {
    feedback.error(t('admin.contentTags.options.full', { max: MAX_INTEREST_OPTIONS }))
  }
}

async function toggleAliases(tag: AdminContentTag) {
  if (aliases.value[tag.id]) {
    const next = { ...aliases.value }
    delete next[tag.id]
    aliases.value = next
    return
  }
  busyId.value = tag.id
  try {
    aliases.value = { ...aliases.value, [tag.id]: await fetchContentTagAliases(tag.id, { apiBase }) }
  } catch (error) {
    handleError(error)
  } finally {
    busyId.value = null
  }
}

async function confirmMerge(canonical: ContentTagRef) {
  const source = merging.value
  if (!source || mergePending.value) return
  mergePending.value = true
  try {
    const result = await aliasContentTag(source.id, canonical.id, { apiBase })
    merging.value = null
    feedback.success({
      title: t('admin.contentTags.merge.done', {
        alias: result.alias.name, canonical: result.canonical.name, count: result.movedArticles
      })
    })
    // 被并掉的若是引导选项，服务端读的时候已换成规范标签：两份都重取
    await Promise.all([loadTags(), loadOptions()])
  } catch (error) {
    handleError(error)
  } finally {
    mergePending.value = false
  }
}

async function removeAlias(tag: AdminContentTag) {
  busyId.value = tag.id
  try {
    await removeContentTagAlias(tag.id, { apiBase })
    feedback.success({ title: t('admin.contentTags.aliasRemoved', { name: tag.name }) })
    await loadTags()
  } catch (error) {
    handleError(error)
  } finally {
    busyId.value = null
  }
}

function search(value: string) {
  keyword.value = value
  void loadTags(1)
}

onMounted(() => {
  void loadTags(1)
  void loadOptions()
})
</script>

<template>
  <div data-testid="admin-content-tags-page" class="space-y-4">
    <PageHeader
      icon="i-lucide-tag"
      :title="t('admin.contentTags.title')"
      :description="t('admin.contentTags.description')"
    />

    <AdminInterestOptionsEditor :options="options" :saving="savingOptions" @change="saveOptions" />

    <div class="flex flex-wrap items-center justify-between gap-3">
      <AdminSearchField
        v-model="keyword"
        test-id="admin-content-tags-search"
        :placeholder="t('admin.contentTags.searchPlaceholder')"
        :disabled="pending"
        @search="search"
      />
      <div class="flex items-center gap-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">
        <span>{{ t('admin.contentTags.total', { count: page.totalElements }) }}</span>
        <md-icon-button
          type="button"
          data-testid="admin-content-tags-refresh"
          :aria-label="t('admin.common.refresh')"
          :disabled="pending || undefined"
          @click="loadTags()"
        >
          <UIcon name="i-lucide-refresh-cw" :class="['size-5', pending && 'animate-spin']" />
        </md-icon-button>
      </div>
    </div>

    <DataTable
      :columns="columns"
      :rows="page.items"
      :loading="pending && page.items.length === 0"
      :empty-text="t('admin.contentTags.empty')"
    >
      <template #cell-name="{ row }">
        <div class="min-w-0">
          <p class="truncate font-medium">{{ (row as AdminContentTag).name }}</p>
          <p v-if="aliases[(row as AdminContentTag).id]" class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ aliases[(row as AdminContentTag).id]!.map(alias => alias.name).join(t('admin.contentTags.aliasSeparator')) || t('admin.contentTags.noAliases') }}
          </p>
        </div>
      </template>
      <template #cell-usage="{ row }">
        <span class="tabular-nums">{{ (row as AdminContentTag).usageCount }}</span>
      </template>
      <template #cell-status="{ row }">
        <span
          v-if="(row as AdminContentTag).canonical"
          class="inline-flex items-center gap-1 text-xs text-[var(--md-sys-color-on-surface-variant)]"
        >
          <UIcon name="i-lucide-corner-down-right" class="size-3.5" />
          {{ t('admin.contentTags.aliasOf', { name: (row as AdminContentTag).canonical!.name }) }}
        </span>
        <md-text-button
          v-else-if="(row as AdminContentTag).aliasCount > 0"
          :data-testid="`admin-content-tag-aliases-${(row as AdminContentTag).id}`"
          :disabled="busyId === (row as AdminContentTag).id || undefined"
          @click="toggleAliases(row as AdminContentTag)"
        >
          {{ t('admin.contentTags.aliasCount', { count: (row as AdminContentTag).aliasCount }) }}
        </md-text-button>
        <span v-if="optionIds.has((row as AdminContentTag).id)" class="ml-2 inline-flex items-center gap-1 text-xs text-orange-600 dark:text-orange-300">
          <UIcon name="i-lucide-sparkles" class="size-3.5" />
          {{ t('admin.contentTags.inOnboarding') }}
        </span>
      </template>
      <template #cell-actions="{ row }">
        <div class="flex justify-end gap-1">
          <template v-if="(row as AdminContentTag).canonical">
            <md-text-button
              :data-testid="`admin-content-tag-unalias-${(row as AdminContentTag).id}`"
              :disabled="busyId === (row as AdminContentTag).id || undefined"
              @click="removeAlias(row as AdminContentTag)"
            >
              {{ t('admin.contentTags.removeAlias') }}
            </md-text-button>
          </template>
          <template v-else>
            <md-text-button
              :data-testid="`admin-content-tag-option-${(row as AdminContentTag).id}`"
              :disabled="savingOptions || undefined"
              @click="toggleOption(row as AdminContentTag)"
            >
              {{ optionIds.has((row as AdminContentTag).id) ? t('admin.contentTags.options.leave') : t('admin.contentTags.options.join') }}
            </md-text-button>
            <md-text-button
              :data-testid="`admin-content-tag-merge-${(row as AdminContentTag).id}`"
              :disabled="busyId === (row as AdminContentTag).id || undefined"
              @click="merging = row as AdminContentTag"
            >
              {{ t('admin.contentTags.mergeInto') }}
            </md-text-button>
          </template>
        </div>
      </template>
    </DataTable>

    <Pagination
      :model-value="page.page"
      :total-pages="page.totalPages"
      :total-elements="page.totalElements"
      :disabled="pending"
      @update:model-value="loadTags"
    />

    <AdminTagMergeDialog
      :source="merging"
      :api-base="apiBase"
      :merging="mergePending"
      @close="merging = null"
      @confirm="confirmMerge"
    />
  </div>
</template>
