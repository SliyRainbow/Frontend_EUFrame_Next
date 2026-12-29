<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import UIcon from '../../ui/UIcon.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import {
  addArticleToCollection,
  createCollectionFolder,
  fetchArticleCollectionMembership,
  fetchMyCollectionFolders,
  removeArticleFromCollection,
  type CollectionFolder,
  type CollectionVisibility
} from '../../../features/content/api/collectionFolders'

const props = withDefaults(defineProps<{
  open: boolean
  articleId: string
  title?: string
  apiBase?: string
}>(), {
  title: '',
  apiBase: undefined
})

const emit = defineEmits<{
  close: []
  membershipChange: [payload: { collected: boolean; collectionIds: string[] }]
}>()

const { t } = useI18n()
const feedback = useFeedback()

const folders = ref<CollectionFolder[]>([])
const selectedIds = ref<string[]>([])
const loading = ref(false)
const loadError = ref<string | null>(null)
const busyFolderIds = ref<string[]>([])

const showCreateForm = ref(false)
const createName = ref('')
const createDescription = ref('')
const createVisibility = ref<CollectionVisibility>('PUBLIC')
const createError = ref<string | null>(null)
const creating = ref(false)

let loadToken = 0

const subtitle = computed(() => (
  props.title?.trim()
    ? t('collections.picker.subtitle', { title: props.title.trim() })
    : t('collections.picker.subtitleFallback')
))

function isSelected(folderId: string): boolean {
  return selectedIds.value.includes(folderId)
}

function isFolderBusy(folderId: string): boolean {
  return busyFolderIds.value.includes(folderId)
}

function setFolderBusy(folderId: string, busy: boolean) {
  busyFolderIds.value = busy
    ? [...new Set([...busyFolderIds.value, folderId])]
    : busyFolderIds.value.filter(id => id !== folderId)
}

function resetCreateForm() {
  showCreateForm.value = false
  createName.value = ''
  createDescription.value = ''
  createVisibility.value = 'PUBLIC'
  createError.value = null
}

async function loadData() {
  if (!props.open || !props.articleId) return
  const token = ++loadToken
  loading.value = true
  loadError.value = null
  try {
    const requestOptions = { apiBase: props.apiBase }
    const [folderList, membership] = await Promise.all([
      fetchMyCollectionFolders(requestOptions),
      fetchArticleCollectionMembership(props.articleId, requestOptions)
    ])
    if (token !== loadToken) return
    folders.value = folderList
    selectedIds.value = [...new Set(membership.collectionIds)]
    emit('membershipChange', {
      collected: selectedIds.value.length > 0,
      collectionIds: [...selectedIds.value]
    })
  } catch (err) {
    if (token !== loadToken) return
    loadError.value = err instanceof Error && err.message ? err.message : t('collections.picker.loadFailed')
  } finally {
    if (token === loadToken) loading.value = false
  }
}

watch(
  () => [props.open, props.articleId] as const,
  ([open]) => {
    if (open) {
      resetCreateForm()
      void loadData()
    } else {
      loadToken += 1
      busyFolderIds.value = []
      resetCreateForm()
    }
  },
  { immediate: true }
)

async function toggleFolder(folder: CollectionFolder) {
  if (!props.articleId || isFolderBusy(folder.id)) return
  const currentlySelected = isSelected(folder.id)
  const nextSelected = !currentlySelected
  const previousIds = [...selectedIds.value]
  const previousCount = folder.itemCount

  setFolderBusy(folder.id, true)
  selectedIds.value = nextSelected
    ? [...new Set([...selectedIds.value, folder.id])]
    : selectedIds.value.filter(id => id !== folder.id)
  folders.value = folders.value.map(item => (
    item.id === folder.id
      ? { ...item, itemCount: Math.max(0, item.itemCount + (nextSelected ? 1 : -1)) }
      : item
  ))

  try {
    const requestOptions = { apiBase: props.apiBase }
    if (nextSelected) {
      await addArticleToCollection(folder.id, props.articleId, requestOptions)
    } else {
      await removeArticleFromCollection(folder.id, props.articleId, requestOptions)
    }
    emit('membershipChange', {
      collected: selectedIds.value.length > 0,
      collectionIds: [...selectedIds.value]
    })
    feedback.success(
      nextSelected
        ? t('collections.picker.addedFeedback', { name: folder.name })
        : t('collections.picker.removedFeedback', { name: folder.name })
    )
  } catch (err) {
    selectedIds.value = previousIds
    folders.value = folders.value.map(item => (
      item.id === folder.id ? { ...item, itemCount: previousCount } : item
    ))
    feedback.error(err instanceof Error ? err : undefined)
  } finally {
    setFolderBusy(folder.id, false)
  }
}

async function handleCreateFolder() {
  if (creating.value) return
  const name = createName.value.trim()
  const description = createDescription.value.trim()
  if (!name) {
    createError.value = t('collections.form.nameRequired')
    return
  }
  if (name.length > 100) {
    createError.value = t('collections.form.nameTooLong')
    return
  }
  if (description.length > 500) {
    createError.value = t('collections.form.descriptionTooLong')
    return
  }

  creating.value = true
  createError.value = null
  try {
    const requestOptions = { apiBase: props.apiBase }
    const created = await createCollectionFolder(
      {
        name,
        description: description || undefined,
        visibility: createVisibility.value
      },
      requestOptions
    )
    folders.value = [...folders.value, created]

    try {
      await addArticleToCollection(created.id, props.articleId, requestOptions)
      selectedIds.value = [...new Set([...selectedIds.value, created.id])]
      folders.value = folders.value.map(item => (
        item.id === created.id ? { ...item, itemCount: item.itemCount + 1 } : item
      ))
      emit('membershipChange', {
        collected: selectedIds.value.length > 0,
        collectionIds: [...selectedIds.value]
      })
      feedback.success(t('collections.picker.createdAndAddedFeedback', { name: created.name }))
    } catch (addErr) {
      feedback.error(addErr instanceof Error ? addErr : undefined)
    }

    resetCreateForm()
  } catch (err) {
    createError.value = err instanceof Error && err.message ? err.message : t('api.content.createCollectionFolder')
  } finally {
    creating.value = false
  }
}
</script>

<template>
  <ModalDialog
    :open="open"
    :title="t('collections.picker.title')"
    icon="i-lucide-bookmark"
    max-width="29rem"
    closable
    :close-label="t('common.close')"
    data-testid="collection-picker-dialog"
    @close="emit('close')"
  >
    <p class="mb-3 text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">
      {{ subtitle }}
    </p>

    <div v-if="loading" data-testid="collection-picker-loading" class="space-y-2.5" aria-hidden="true">
      <div v-for="i in 3" :key="i" class="ef-shimmer h-14 w-full rounded-2xl" />
    </div>

    <LoadErrorState
      v-else-if="loadError"
      compact
      data-testid="collection-picker-error"
      :message="loadError"
      :pending="loading"
      @retry="loadData"
    />

    <template v-else>
      <p
        v-if="folders.length === 0"
        data-testid="collection-picker-empty"
        class="rounded-2xl bg-[var(--md-sys-color-surface-container-low)] px-4 py-6 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]"
      >
        {{ t('collections.picker.empty') }}
      </p>

      <ul v-else data-testid="collection-picker-list" class="space-y-2">
        <li v-for="folder in folders" :key="folder.id">
          <label
            :data-testid="`collection-picker-folder-${folder.id}`"
            class="flex cursor-pointer items-center gap-3 rounded-2xl border px-3.5 py-2.5 transition"
            :class="[
              isSelected(folder.id)
                ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/35'
                : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] hover:bg-[var(--md-sys-color-surface-container)]',
              isFolderBusy(folder.id) ? 'pointer-events-none opacity-60' : ''
            ]"
          >
            <input
              type="checkbox"
              :data-testid="`collection-picker-checkbox-${folder.id}`"
              :checked="isSelected(folder.id)"
              :disabled="isFolderBusy(folder.id)"
              class="size-4 shrink-0 accent-[var(--md-sys-color-primary)]"
              @change="toggleFolder(folder)"
            >
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <span class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                  {{ folder.name }}
                </span>
                <span
                  v-if="folder.isDefault"
                  class="shrink-0 rounded-full bg-[var(--md-sys-color-secondary-container)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--md-sys-color-on-secondary-container)]"
                >
                  {{ t('collections.defaultBadge') }}
                </span>
              </div>
              <div class="mt-0.5 flex items-center gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                <span>{{ t('collections.itemCount', { count: folder.itemCount }) }}</span>
                <span aria-hidden="true">·</span>
                <span class="inline-flex items-center gap-1">
                  <UIcon :name="folder.visibility === 'PRIVATE' ? 'i-lucide-lock' : 'i-lucide-globe'" class="size-3" />
                  {{ folder.visibility === 'PRIVATE' ? t('collections.visibility.PRIVATE') : t('collections.visibility.PUBLIC') }}
                </span>
              </div>
            </div>
          </label>
        </li>
      </ul>

      <div class="mt-3 border-t border-[var(--md-sys-color-outline-variant)] pt-3">
        <button
          v-if="!showCreateForm"
          type="button"
          data-testid="collection-picker-create-toggle"
          class="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-dashed border-[var(--md-sys-color-outline)] px-4 py-2 text-sm font-semibold text-[var(--md-sys-color-primary)] transition hover:bg-[var(--md-sys-color-surface-container)]"
          @click="showCreateForm = true"
        >
          <UIcon name="i-lucide-folder-plus" class="size-4" />
          {{ t('collections.picker.createToggle') }}
        </button>

        <form
          v-else
          data-testid="collection-picker-create-form"
          class="space-y-3 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] p-3.5"
          @submit.prevent="handleCreateFolder"
        >
          <div>
            <label class="mb-1 block text-xs font-semibold text-[var(--md-sys-color-on-surface)]" for="picker-folder-name">
              {{ t('collections.form.nameLabel') }}
            </label>
            <input
              id="picker-folder-name"
              v-model="createName"
              type="text"
              maxlength="100"
              data-testid="collection-picker-create-name"
              :placeholder="t('collections.form.namePlaceholder')"
              class="w-full rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3 py-2 text-sm text-[var(--md-sys-color-on-surface)] outline-none focus:border-[var(--md-sys-color-primary)]"
            >
          </div>

          <div>
            <label class="mb-1 block text-xs font-semibold text-[var(--md-sys-color-on-surface)]" for="picker-folder-description">
              {{ t('collections.form.descriptionLabel') }}
            </label>
            <input
              id="picker-folder-description"
              v-model="createDescription"
              type="text"
              maxlength="500"
              data-testid="collection-picker-create-description"
              :placeholder="t('collections.form.descriptionPlaceholder')"
              class="w-full rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3 py-2 text-sm text-[var(--md-sys-color-on-surface)] outline-none focus:border-[var(--md-sys-color-primary)]"
            >
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
              {{ t('collections.form.visibilityLabel') }}
            </span>
            <div class="inline-flex rounded-full bg-[var(--md-sys-color-surface-container)] p-0.5">
              <button
                type="button"
                data-testid="collection-picker-create-visibility-PUBLIC"
                :aria-pressed="createVisibility === 'PUBLIC' ? 'true' : 'false'"
                class="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition"
                :class="createVisibility === 'PUBLIC'
                  ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                  : 'text-[var(--md-sys-color-on-surface-variant)]'"
                @click="createVisibility = 'PUBLIC'"
              >
                <UIcon name="i-lucide-globe" class="size-3.5" />
                {{ t('collections.visibility.PUBLIC') }}
              </button>
              <button
                type="button"
                data-testid="collection-picker-create-visibility-PRIVATE"
                :aria-pressed="createVisibility === 'PRIVATE' ? 'true' : 'false'"
                class="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition"
                :class="createVisibility === 'PRIVATE'
                  ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                  : 'text-[var(--md-sys-color-on-surface-variant)]'"
                @click="createVisibility = 'PRIVATE'"
              >
                <UIcon name="i-lucide-lock" class="size-3.5" />
                {{ t('collections.visibility.PRIVATE') }}
              </button>
            </div>
          </div>

          <p
            v-if="createError"
            data-testid="collection-picker-create-error"
            role="alert"
            class="text-xs font-medium text-[var(--md-sys-color-error)]"
          >
            {{ createError }}
          </p>

          <div class="flex items-center justify-end gap-2">
            <md-text-button type="button" :disabled="creating || undefined" @click="resetCreateForm">
              {{ t('collections.picker.createCancel') }}
            </md-text-button>
            <md-filled-button type="submit" data-testid="collection-picker-create-submit" :disabled="creating || undefined">
              {{ creating ? t('collections.picker.creating') : t('collections.picker.createSubmit') }}
            </md-filled-button>
          </div>
        </form>
      </div>
    </template>

    <template #actions>
      <md-filled-tonal-button type="button" data-testid="collection-picker-done" @click="emit('close')">
        {{ t('collections.picker.done') }}
      </md-filled-tonal-button>
    </template>
  </ModalDialog>
</template>
