<script setup lang="ts">
import EmptyState from '../../ui/EmptyState.vue'
import IconButton from '../../ui/IconButton.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
/**
 * 通用媒体资源库选择弹窗（创作中心与管理端稿件修订共用）：
 * - 单选点击后确认或双击即刻确认；多选按点选顺序排队并编号，`usedIds` 内的资源标「已添加」不可重复选；
 * - 支持按文件名关键词即时检索（带防抖与一键清除）；
 * - 支持可选的作用域切换（如后台修订态的「原作者作品素材 / 我的工作媒体库」）及多类型筛选胶囊。
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '#imports'
import {
  useMediaAssetCatalog,
  type MediaAssetCatalogLoader
} from '../../../composables/media/useMediaAssetCatalog'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useTablist } from '../../../composables/ui/useTablist'
import type { MediaAssetKind, MediaAssetSummary } from '../../../features/media/model/asset'
import MediaAssetLibraryOption from './MediaAssetLibraryOption.vue'

export type MediaAssetLibraryPurpose = 'select' | 'insert' | 'add'

export interface MediaAssetLibraryScopeOption {
  value: string
  label: string
  hint?: string
}

const ALL_MEDIA_KINDS: readonly MediaAssetKind[] = [
  'IMAGE', 'VIDEO', 'AUDIO', 'SUBTITLE', 'LYRICS', 'ARCHIVE', 'DOCUMENT', 'OTHER'
]

const props = withDefaults(defineProps<{
  open: boolean
  /** 单一固定媒体类型（创作中心单槽位默认传入） */
  kind?: MediaAssetKind
  /** 允许的多种媒体类型（如游戏展映媒体支持 `['IMAGE', 'VIDEO']`，不传且无 `kind` 时允许全部类型） */
  kinds?: readonly MediaAssetKind[]
  /** 单选时预先选中的资源（替换已有媒体时） */
  selected?: MediaAssetSummary | null
  multiple?: boolean
  max?: number
  usedIds?: readonly string[]
  purpose?: MediaAssetLibraryPurpose
  /** 可选的作用域分段（如后台修订态区分「原作者作品素材」与「我的工作媒体库」） */
  scopes?: readonly MediaAssetLibraryScopeOption[]
  defaultScope?: string
  /** 自定义弹窗标题（未提供时按 purpose 取默认标题） */
  titleOverride?: string
  /** 自定义目录加载器（后台修订态传入受控稿件媒体库加载器） */
  loader?: MediaAssetCatalogLoader
}>(), {
  kind: undefined,
  kinds: undefined,
  selected: null,
  multiple: false,
  max: Number.POSITIVE_INFINITY,
  usedIds: () => [],
  purpose: 'select',
  scopes: undefined,
  defaultScope: undefined,
  titleOverride: undefined,
  loader: undefined
})

const emit = defineEmits<{
  'update:open': [value: boolean]
  /** 单选确认 */
  'select': [asset: MediaAssetSummary]
  /** 多选确认，按点选顺序 */
  'select-many': [assets: MediaAssetSummary[]]
  'cancel': []
}>()

const { t } = useI18n()
const { sessionKey } = useAuthSession()
const picked = ref<MediaAssetSummary[]>([])
const searchInput = ref('')
const activeKeyword = ref('')
const activeKindFilter = ref<MediaAssetKind | ''>('')
const activeScope = ref('')
let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null

const allowedKinds = computed<readonly MediaAssetKind[]>(() => {
  if (props.kinds?.length) return props.kinds
  if (props.kind) return [props.kind]
  return ALL_MEDIA_KINDS
})

const showKindFilter = computed(() => allowedKinds.value.length > 1)

const effectiveKinds = computed<readonly MediaAssetKind[] | undefined>(() => {
  if (activeKindFilter.value) return [activeKindFilter.value]
  if (props.kinds?.length) return props.kinds
  if (props.kind) return [props.kind]
  return undefined
})

const effectiveSingleKind = computed<MediaAssetKind | undefined>(() => (
  effectiveKinds.value?.length === 1 ? effectiveKinds.value[0] : undefined
))

const currentScopeOption = computed(() => (
  props.scopes?.find(option => option.value === activeScope.value) ?? null
))

const catalog = useMediaAssetCatalog({
  kind: effectiveSingleKind,
  kinds: effectiveKinds,
  keyword: activeKeyword,
  scope: computed(() => activeScope.value || undefined),
  loader: props.loader
})

const used = computed(() => new Set(props.usedIds))
const limited = computed(() => props.multiple && Number.isFinite(props.max))
const full = computed(() => props.multiple && picked.value.length >= props.max)
const isImageGrid = computed(() => effectiveSingleKind.value === 'IMAGE')
const dialogTitle = computed(() => (
  props.titleOverride || t(`creator.mediaAsset.library.title.${props.purpose}`)
))
const leadText = computed(() => {
  if (currentScopeOption.value?.hint) return currentScopeOption.value.hint
  if (props.multiple) return t(`creator.mediaAsset.library.hint.${props.purpose}`)
  if (effectiveSingleKind.value) return t(`creator.mediaAsset.kind.${effectiveSingleKind.value}`)
  return t('creator.mediaAsset.library.allKinds')
})
const confirmLabel = computed(() => props.multiple && picked.value.length
  ? t(`creator.mediaAsset.library.confirmCount.${props.purpose}`, { count: picked.value.length })
  : t(`creator.mediaAsset.library.confirm.${props.purpose}`))
const pickedSummary = computed(() => limited.value
  ? t('creator.mediaAsset.library.pickedOf', { count: picked.value.length, max: props.max })
  : t('creator.mediaAsset.library.picked', { count: picked.value.length }))

function clearSearchTimer(): void {
  if (searchDebounceTimer !== null) {
    clearTimeout(searchDebounceTimer)
    searchDebounceTimer = null
  }
}

function resolveInitialScope(): string {
  if (props.defaultScope && props.scopes?.some(item => item.value === props.defaultScope)) {
    return props.defaultScope
  }
  return props.scopes?.[0]?.value ?? ''
}

function onSearchInput(event: Event): void {
  const next = (event.target as HTMLInputElement).value
  searchInput.value = next
  clearSearchTimer()
  searchDebounceTimer = setTimeout(() => {
    searchDebounceTimer = null
    if (!props.open) return
    const trimmed = next.trim()
    if (trimmed === activeKeyword.value) return
    activeKeyword.value = trimmed
    void catalog.reload()
  }, 220)
}

function commitSearchNow(): void {
  clearSearchTimer()
  const trimmed = searchInput.value.trim()
  if (trimmed === activeKeyword.value) return
  activeKeyword.value = trimmed
  if (props.open) void catalog.reload()
}

function clearSearch(): void {
  clearSearchTimer()
  searchInput.value = ''
  if (activeKeyword.value !== '') {
    activeKeyword.value = ''
    if (props.open) void catalog.reload()
  }
}

function switchScope(nextScope: string): void {
  if (activeScope.value === nextScope) return
  activeScope.value = nextScope
  if (props.open) void catalog.reload()
}

const hasScopeTabs = computed(() => Boolean(props.scopes && props.scopes.length > 1))

const {
  tablistRef: scopeTablistRef,
  tablistAttrs: scopeTablistAttrs,
  tabAttrs: scopeTabAttrs,
  panelAttrs: scopePanelAttrs,
  onKeydown: onScopeTabKeydown
} = useTablist<string>({
  keys: () => (props.scopes ?? []).map(option => option.value),
  activeKey: activeScope,
  onSelect: switchScope,
  isPanelMounted: key => hasScopeTabs.value && key === activeScope.value
})

function switchKindFilter(nextKind: MediaAssetKind | ''): void {
  if (activeKindFilter.value === nextKind) return
  activeKindFilter.value = nextKind
  if (props.open) void catalog.reload()
}

function orderOf(asset: MediaAssetSummary): number {
  return picked.value.findIndex(item => item.id === asset.id) + 1
}

function toggle(asset: MediaAssetSummary): void {
  if (used.value.has(asset.id)) return
  if (!props.multiple) {
    picked.value = [asset]
    return
  }
  if (orderOf(asset)) picked.value = picked.value.filter(item => item.id !== asset.id)
  else if (!full.value) picked.value = [...picked.value, asset]
}

function activate(asset: MediaAssetSummary): void {
  if (props.multiple || used.value.has(asset.id)) return
  picked.value = [asset]
  confirm()
}

function close(): void {
  emit('update:open', false)
  emit('cancel')
}

function confirm(): void {
  const [first] = picked.value
  if (!first) return
  if (props.multiple) emit('select-many', [...picked.value])
  else emit('select', first)
  emit('update:open', false)
}

watch(() => props.open, (open) => {
  if (import.meta.server) return
  clearSearchTimer()
  if (!open) {
    document.body.style.removeProperty('overflow')
    return
  }
  searchInput.value = ''
  activeKeyword.value = ''
  activeKindFilter.value = ''
  activeScope.value = resolveInitialScope()
  picked.value = !props.multiple && props.selected ? [props.selected] : []
  document.body.style.overflow = 'hidden'
  void catalog.reload()
}, { immediate: true })

watch(() => [props.kind, props.kinds?.join(',')], () => {
  if (!props.open) return
  activeKindFilter.value = ''
  picked.value = []
  void catalog.reload()
})

watch(sessionKey, () => {
  picked.value = []
  if (props.open) close()
}, { flush: 'sync' })

onBeforeUnmount(() => {
  clearSearchTimer()
  if (!import.meta.server) {
    document.body.style.removeProperty('overflow')
  }
})
</script>

<template>
  <ModalDialog
    :open="open"
    data-testid="media-asset-library-dialog"
    icon="i-lucide-library"
    :title="dialogTitle"
    max-width="64rem"
    closable
    :close-label="t('common.close')"
    @close="close"
  >
    <div class="flex flex-col gap-3.5">
      <!-- 作用域分段胶囊（后台修订态区分「原作者作品素材」与「我的工作媒体库」） + 文件名即时检索栏 -->
      <div class="library-toolbar">
        <div
          v-if="hasScopeTabs"
          ref="scopeTablistRef"
          v-bind="scopeTablistAttrs"
          :aria-label="t('creator.mediaAsset.library.scopeLabel')"
          class="library-scope-tabs"
          @keydown="onScopeTabKeydown"
        >
          <button
            v-for="scopeOption in scopes"
            :key="scopeOption.value"
            type="button"
            v-bind="scopeTabAttrs(scopeOption.value)"
            :data-testid="`media-library-scope-${scopeOption.value}`"
            class="library-scope-tab"
            :class="{ 'library-scope-tab--active': activeScope === scopeOption.value }"
            @click="switchScope(scopeOption.value)"
          >
            {{ scopeOption.label }}
          </button>
        </div>

        <label class="library-search">
          <UIcon name="i-lucide-search" class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
          <input
            :value="searchInput"
            type="search"
            maxlength="100"
            data-testid="media-library-search"
            class="library-search__input"
            :placeholder="t('creator.mediaAsset.library.searchPlaceholder')"
            :aria-label="t('creator.mediaAsset.library.searchPlaceholder')"
            @input="onSearchInput"
            @keydown.enter.prevent="commitSearchNow"
          >
          <IconButton
            v-if="searchInput"
            data-testid="media-library-search-clear"
            size="compact"
            variant="standard"
            icon="i-lucide-x"
            :label="t('creator.mediaAsset.library.clearSearch')"
            @click="clearSearch"
          />
        </label>
      </div>

      <!-- 多类型允许时的类型筛选胶囊（例如游戏展映图片/视频、独立附加下载全类型） -->
      <div v-bind="hasScopeTabs ? scopePanelAttrs() : undefined" class="flex flex-col gap-3.5">
        <div v-if="showKindFilter" class="library-kind-pills">
          <button
            type="button"
            data-testid="media-library-kind-ALL"
            class="library-kind-pill"
            :class="{ 'library-kind-pill--active': activeKindFilter === '' }"
            @click="switchKindFilter('')"
          >
            {{ t('creator.mediaAsset.library.allKinds') }}
          </button>
          <button
            v-for="itemKind in allowedKinds"
            :key="itemKind"
            type="button"
            :data-testid="`media-library-kind-${itemKind}`"
            class="library-kind-pill"
            :class="{ 'library-kind-pill--active': activeKindFilter === itemKind }"
            @click="switchKindFilter(itemKind)"
          >
            {{ t(`creator.mediaAsset.kind.${itemKind}`) }}
          </button>
        </div>

        <p class="ui-dialog-lead !mb-0 text-xs">
          {{ leadText }}
        </p>

        <div
          v-if="catalog.items.value.length"
          role="listbox"
          :aria-label="dialogTitle"
          :aria-multiselectable="multiple"
          class="grid"
          :class="isImageGrid ? 'grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-5' : 'grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3'"
        >
          <MediaAssetLibraryOption
            v-for="asset in catalog.items.value"
            :key="asset.id"
            :asset="asset"
            :order="orderOf(asset)"
            :multiple="multiple"
            :used="used.has(asset.id)"
            :blocked="full && !orderOf(asset)"
            :compact-row="Boolean(effectiveKinds === undefined || effectiveKinds.length > 1)"
            @toggle="toggle(asset)"
            @activate="activate(asset)"
          />
        </div>

        <div v-else-if="catalog.pending.value" class="grid min-h-60 place-items-center" aria-live="polite">
          <div class="flex items-center gap-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">
            <span class="size-5 animate-spin rounded-full border-2 border-current border-r-transparent" />
            {{ t('creator.mediaAsset.library.loading') }}
          </div>
        </div>

        <LoadErrorState v-else-if="catalog.error.value" compact :pending="catalog.pending.value" :message="t('creator.mediaAsset.library.failed')" @retry="catalog.reload" />

        <EmptyState
          v-else
          plain
          icon="i-lucide-library"
          :message="activeKeyword ? t('creator.mediaAsset.library.emptySearch') : t('creator.mediaAsset.library.empty')"
        />

        <div v-if="catalog.items.value.length && catalog.hasMore.value" class="flex justify-center pt-1">
          <button
            type="button"
            data-testid="media-library-load-more"
            :disabled="catalog.pending.value"
            class="ui-dialog-btn ui-dialog-btn--text border border-[var(--md-sys-color-outline-variant)]"
            @click="catalog.loadMore"
          >
            <span v-if="catalog.pending.value" class="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
            <UIcon v-else name="i-lucide-chevron-down" class="size-4" />
            {{ catalog.pending.value ? t('creator.mediaAsset.library.loading') : t('creator.mediaAsset.library.loadMore') }}
          </button>
        </div>
      </div>
    </div>

    <template #actions>
      <div v-if="multiple" class="mr-auto flex min-w-0 items-center gap-1 self-center text-sm" aria-live="polite">
        <span data-testid="media-library-picked" class="tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ pickedSummary }}</span>
        <button v-if="picked.length" type="button" data-testid="media-library-clear" class="h-8 rounded-full px-3 text-xs font-semibold text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-highest)]" @click="picked = []">
          {{ t('creator.mediaAsset.library.clear') }}
        </button>
        <span v-if="full" data-testid="media-library-full" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('creator.mediaAsset.library.full') }}</span>
      </div>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="close">
        {{ t('common.cancel') }}
      </button>
      <button type="button" data-testid="media-library-confirm" :disabled="!picked.length" class="ui-dialog-btn ui-dialog-btn--primary tabular-nums" @click="confirm">
        {{ confirmLabel }}
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped>
.library-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.library-scope-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 9999px;
  background: var(--md-sys-color-surface-container);
}

.library-scope-tab {
  height: 32px;
  padding: 0 14px;
  border: 0;
  border-radius: 9999px;
  color: var(--md-sys-color-on-surface-variant);
  background: transparent;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}

.library-scope-tab:hover:not(.library-scope-tab--active) {
  background: color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent);
}

.library-scope-tab--active {
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.library-search {
  display: flex;
  min-width: min(100%, 240px);
  flex: 1 1 240px;
  height: 38px;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  border-radius: 9999px;
  background: var(--md-sys-color-surface-container);
  transition: box-shadow 140ms ease;
}

.library-search:focus-within {
  box-shadow: inset 0 0 0 1.5px var(--md-sys-color-primary);
}

.library-search__input {
  width: 100%;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--md-sys-color-on-surface);
  font-size: 13px;
}

.library-search__input::-webkit-search-cancel-button {
  display: none;
}

.library-kind-pills {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.library-kind-pill {
  height: 28px;
  padding: 0 12px;
  border: 0;
  border-radius: 9999px;
  color: var(--md-sys-color-on-surface-variant);
  background: var(--md-sys-color-surface-container);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}

.library-kind-pill:hover:not(.library-kind-pill--active) {
  background: var(--md-sys-color-surface-container-high);
}

.library-kind-pill--active {
  color: var(--md-sys-color-on-primary-container);
  background: var(--md-sys-color-primary-container);
}
</style>
