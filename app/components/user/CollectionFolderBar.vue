<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue'
import { useI18n } from '#imports'
import SearchField from '../ui/SearchField.vue'
import UIcon from '../ui/UIcon.vue'
import type { CollectionFolder } from '../../features/content/api/collectionFolders'
import {
  COLLECTION_ARTICLE_MEDIA_TYPES,
  COLLECTION_MAX_KEYWORD_LENGTH,
  type CollectionArticleType
} from '../../features/content/api/userContent'

const SEARCH_DEBOUNCE_MS = 300
const TYPE_FILTER_OPTIONS: ReadonlyArray<{ key: 'ALL' | CollectionArticleType, value: CollectionArticleType | null }> = [
  { key: 'ALL', value: null },
  ...COLLECTION_ARTICLE_MEDIA_TYPES.map(value => ({ key: value, value }))
]

const props = withDefaults(defineProps<{
  folders: CollectionFolder[]
  selectedFolderId: string | null
  isSelf: boolean
  pending?: boolean
  busyFolderId?: string | null
  selectedType?: CollectionArticleType | null
  keyword?: string
}>(), {
  pending: false,
  busyFolderId: null,
  selectedType: null,
  keyword: ''
})

const emit = defineEmits<{
  'select': [folderId: string | null]
  'create': []
  'edit': [folder: CollectionFolder]
  'toggleVisibility': [folder: CollectionFolder]
  'delete': [folder: CollectionFolder]
  'update:type': [type: CollectionArticleType | null]
  'update:keyword': [keyword: string]
}>()

const { t } = useI18n()

const keywordInput = ref(props.keyword)
let searchTimer: ReturnType<typeof setTimeout> | null = null

function cancelScheduledSearch() {
  if (searchTimer !== null) {
    clearTimeout(searchTimer)
    searchTimer = null
  }
}

watch(() => props.keyword, (next) => {
  if (next !== keywordInput.value) {
    cancelScheduledSearch()
    keywordInput.value = next
  }
})

onScopeDispose(cancelScheduledSearch)

function onKeywordInput(value: string) {
  const clamped = value.slice(0, COLLECTION_MAX_KEYWORD_LENGTH)
  keywordInput.value = clamped
  cancelScheduledSearch()
  searchTimer = setTimeout(() => {
    searchTimer = null
    emit('update:keyword', clamped.trim())
  }, SEARCH_DEBOUNCE_MS)
}

function onKeywordSubmit(value: string) {
  cancelScheduledSearch()
  const clamped = value.slice(0, COLLECTION_MAX_KEYWORD_LENGTH)
  keywordInput.value = clamped
  emit('update:keyword', clamped.trim())
}

const selectedFolder = computed<CollectionFolder | null>(() => (
  props.selectedFolderId
    ? props.folders.find(folder => folder.id === props.selectedFolderId) ?? null
    : null
))

const shouldRender = computed(() => props.isSelf || props.folders.length > 0)
</script>

<template>
  <div v-if="shouldRender" data-testid="collection-folder-bar" class="space-y-3 px-4 pt-3 pb-1 sm:px-6">
    <div class="flex flex-wrap items-center gap-2">
      <button
        type="button"
        data-testid="collection-folder-all"
        :aria-pressed="selectedFolderId === null ? 'true' : 'false'"
        :class="[
          'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors',
          selectedFolderId === null
            ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
            : 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)] dark:bg-[var(--md-sys-color-surface-container)]'
        ]"
        @click="emit('select', null)"
      >
        <UIcon name="i-lucide-bookmark" class="size-3.5" />
        {{ t('collections.allFavorites') }}
      </button>

      <template v-if="pending && folders.length === 0">
        <div v-for="i in 3" :key="i" class="ef-shimmer h-8 w-24 rounded-full" aria-hidden="true" />
      </template>

      <button
        v-for="folder in folders"
        :key="folder.id"
        type="button"
        :data-testid="`collection-folder-pill-${folder.id}`"
        :aria-pressed="selectedFolderId === folder.id ? 'true' : 'false'"
        :class="[
          'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors',
          selectedFolderId === folder.id
            ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
            : 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)] dark:bg-[var(--md-sys-color-surface-container)]'
        ]"
        @click="emit('select', folder.id)"
      >
        <UIcon
          v-if="isSelf"
          :name="folder.visibility === 'PRIVATE' ? 'i-lucide-lock' : 'i-lucide-globe'"
          class="size-3.5 shrink-0"
        />
        <UIcon v-else name="i-lucide-folder" class="size-3.5 shrink-0" />
        <span class="max-w-[11rem] truncate">{{ folder.name }}</span>
        <span
          :class="[
            'inline-flex h-4 min-w-[1.125rem] items-center justify-center rounded-full px-1 text-[0.6875rem] font-bold tabular-nums',
            selectedFolderId === folder.id
              ? 'bg-[var(--md-sys-color-on-primary)]/20 text-[var(--md-sys-color-on-primary)]'
              : 'bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface-variant)] dark:bg-[var(--md-sys-color-surface-container-high)]'
          ]"
        >
          {{ folder.itemCount }}
        </span>
      </button>

      <button
        v-if="isSelf"
        type="button"
        data-testid="collection-folder-create-btn"
        class="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-dashed border-[var(--md-sys-color-outline)] px-3 text-xs font-semibold text-[var(--md-sys-color-primary)] transition hover:bg-[var(--md-sys-color-surface-container)]"
        @click="emit('create')"
      >
        <UIcon name="i-lucide-folder-plus" class="size-3.5" />
        {{ t('collections.manage.newFolder') }}
      </button>
    </div>

    <div
      v-if="selectedFolder"
      data-testid="collection-folder-header"
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-4 py-3 dark:bg-[var(--md-sys-color-surface-container)]"
    >
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="truncate text-sm font-bold text-[var(--md-sys-color-on-surface)]">
            {{ selectedFolder.name }}
          </h3>
          <span
            v-if="selectedFolder.isDefault"
            data-testid="collection-folder-default-badge"
            class="rounded-full bg-[var(--md-sys-color-secondary-container)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--md-sys-color-on-secondary-container)]"
          >
            {{ t('collections.defaultBadge') }}
          </span>
          <span
            data-testid="collection-folder-visibility-badge"
            class="inline-flex items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--md-sys-color-on-surface-variant)]"
          >
            <UIcon :name="selectedFolder.visibility === 'PRIVATE' ? 'i-lucide-lock' : 'i-lucide-globe'" class="size-3" />
            {{ selectedFolder.visibility === 'PRIVATE' ? t('collections.visibility.PRIVATE') : t('collections.visibility.PUBLIC') }}
          </span>
          <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('collections.itemCount', { count: selectedFolder.itemCount }) }}
          </span>
        </div>
        <p
          v-if="selectedFolder.description"
          class="mt-1 text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ selectedFolder.description }}
        </p>
      </div>

      <div v-if="isSelf" class="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          data-testid="collection-folder-toggle-visibility"
          :disabled="busyFolderId === selectedFolder.id"
          class="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-3 text-xs font-semibold text-[var(--md-sys-color-on-surface)] transition hover:bg-[var(--md-sys-color-surface-container-high)] disabled:cursor-not-allowed disabled:opacity-50"
          @click="emit('toggleVisibility', selectedFolder)"
        >
          <UIcon :name="selectedFolder.visibility === 'PUBLIC' ? 'i-lucide-lock' : 'i-lucide-globe'" class="size-3.5" />
          {{ selectedFolder.visibility === 'PUBLIC' ? t('collections.manage.makePrivate') : t('collections.manage.makePublic') }}
        </button>

        <button
          type="button"
          data-testid="collection-folder-edit-btn"
          :disabled="busyFolderId === selectedFolder.id"
          class="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-3 text-xs font-semibold text-[var(--md-sys-color-on-surface)] transition hover:bg-[var(--md-sys-color-surface-container-high)] disabled:cursor-not-allowed disabled:opacity-50"
          @click="emit('edit', selectedFolder)"
        >
          <UIcon name="i-lucide-pencil" class="size-3.5" />
          {{ t('collections.manage.editFolder') }}
        </button>

        <button
          v-if="!selectedFolder.isDefault"
          type="button"
          data-testid="collection-folder-delete-btn"
          :disabled="busyFolderId === selectedFolder.id"
          class="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--md-sys-color-error)]/40 bg-[var(--md-sys-color-error-container)]/35 px-3 text-xs font-semibold text-[var(--md-sys-color-error)] transition hover:bg-[var(--md-sys-color-error-container)]/60 disabled:cursor-not-allowed disabled:opacity-50"
          @click="emit('delete', selectedFolder)"
        >
          <UIcon name="i-lucide-trash-2" class="size-3.5" />
          {{ t('collections.manage.deleteFolder') }}
        </button>
      </div>
    </div>

    <div
      data-testid="collection-filters"
      class="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
    >
      <div
        role="group"
        data-testid="collection-type-filters"
        :aria-label="t('collections.filters.typeLabel')"
        class="flex flex-wrap items-center gap-1.5"
      >
        <button
          v-for="option in TYPE_FILTER_OPTIONS"
          :key="option.key"
          type="button"
          :data-testid="`collection-type-chip-${option.key.toLowerCase()}`"
          :aria-pressed="selectedType === option.value ? 'true' : 'false'"
          :class="[
            'inline-flex h-7 shrink-0 items-center rounded-full px-3 text-xs font-semibold transition-colors',
            selectedType === option.value
              ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
              : 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)] dark:bg-[var(--md-sys-color-surface-container)]'
          ]"
          @click="emit('update:type', option.value)"
        >
          {{ t(`collections.filters.types.${option.key}`) }}
        </button>
      </div>

      <SearchField
        :model-value="keywordInput"
        test-id="collection-search-input"
        :maxlength="COLLECTION_MAX_KEYWORD_LENGTH"
        :placeholder="t('collections.filters.searchPlaceholder')"
        :aria-label="t('collections.filters.searchLabel')"
        @update:model-value="onKeywordInput"
        @search="onKeywordSubmit"
      />
    </div>
  </div>
</template>
