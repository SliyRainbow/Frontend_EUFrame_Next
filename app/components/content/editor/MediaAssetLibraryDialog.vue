<script setup lang="ts">
/**
 * 从自己的媒体资源库里挑资源。
 *
 * 单选（封面、视频文件等）点一项再确认，双击直接确认；多选（正文插图、图集加图）按点选顺序排队，
 * 确认时按这个顺序一次交出。purpose 决定标题与确认按钮的说法；usedIds 里的资源标「已添加」不能再选；
 * max 是本次最多还能选几项（如图集剩余名额）。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useMediaAssetCatalog } from '../../../composables/content/useMediaAssetCatalog'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import type { MediaAssetKind, MediaAssetSummary } from '../../../features/content/model/media-asset'
import MediaAssetLibraryOption from './MediaAssetLibraryOption.vue'

export type MediaAssetLibraryPurpose = 'select' | 'insert' | 'add'

const props = withDefaults(defineProps<{
  open: boolean
  kind: MediaAssetKind
  /** 单选时预先选中的资源（替换已有媒体时） */
  selected?: MediaAssetSummary | null
  multiple?: boolean
  max?: number
  usedIds?: readonly string[]
  purpose?: MediaAssetLibraryPurpose
}>(), {
  selected: null,
  multiple: false,
  max: Number.POSITIVE_INFINITY,
  usedIds: () => [],
  purpose: 'select'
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
const panel = ref<HTMLElement | null>(null)
const picked = ref<MediaAssetSummary[]>([])
const catalog = useMediaAssetCatalog({ kind: computed(() => props.kind) })
const used = computed(() => new Set(props.usedIds))
const limited = computed(() => props.multiple && Number.isFinite(props.max))
const full = computed(() => props.multiple && picked.value.length >= props.max)
const isImageGrid = computed(() => props.kind === 'IMAGE')
const confirmLabel = computed(() => props.multiple && picked.value.length
  ? t(`creator.mediaAsset.library.confirmCount.${props.purpose}`, { count: picked.value.length })
  : t(`creator.mediaAsset.library.confirm.${props.purpose}`))
const pickedSummary = computed(() => limited.value
  ? t('creator.mediaAsset.library.pickedOf', { count: picked.value.length, max: props.max })
  : t('creator.mediaAsset.library.picked', { count: picked.value.length }))
/** 打开前的焦点，关闭时还回去（前提是焦点还留在弹窗里、没被宿主接走） */
let returnFocus: HTMLElement | null = null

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

function onKeydown(event: KeyboardEvent): void {
  if (props.open && event.key === 'Escape') close()
}

watch(() => props.open, (open) => {
  // immediate 触发也会跑在 SSR 里，document 只在客户端可用
  if (import.meta.server) return
  if (!open) {
    document.body.style.removeProperty('overflow')
    const active = document.activeElement
    if (returnFocus?.isConnected && (active === document.body || panel.value?.contains(active))) {
      returnFocus.focus({ preventScroll: true })
    }
    returnFocus = null
    return
  }
  returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  picked.value = !props.multiple && props.selected ? [props.selected] : []
  document.body.style.overflow = 'hidden'
  void catalog.reload()
  void nextTick(() => panel.value?.focus())
}, { immediate: true })

watch(() => props.kind, () => {
  if (!props.open) return
  picked.value = []
  void catalog.reload()
})
watch(sessionKey, () => {
  picked.value = []
  if (props.open) close()
}, { flush: 'sync' })

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  document.body.style.removeProperty('overflow')
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      data-testid="media-asset-library-dialog"
      class="fixed inset-0 z-[70] flex items-end bg-black/55 sm:items-center sm:justify-center sm:p-6"
      @click.self="close"
    >
      <section
        ref="panel"
        role="dialog"
        aria-modal="true"
        :aria-label="t(`creator.mediaAsset.library.title.${purpose}`)"
        tabindex="-1"
        class="flex h-full w-full flex-col overflow-hidden bg-[var(--md-sys-color-surface-container-lowest)] outline-none sm:h-auto sm:max-h-[min(52rem,calc(100vh-3rem))] sm:max-w-5xl sm:rounded-lg"
      >
        <header class="flex min-h-16 items-center justify-between gap-4 border-b border-[var(--md-sys-color-outline-variant)] px-4 sm:px-5">
          <div class="min-w-0">
            <h2 class="truncate text-base font-semibold text-[var(--md-sys-color-on-surface)]">{{ t(`creator.mediaAsset.library.title.${purpose}`) }}</h2>
            <p class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ multiple ? t(`creator.mediaAsset.library.hint.${purpose}`) : t(`creator.mediaAsset.kind.${kind}`) }}
            </p>
          </div>
          <button type="button" class="grid size-10 shrink-0 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)]" :title="t('common.close')" :aria-label="t('common.close')" @click="close">
            <UIcon name="i-lucide-x" class="size-5" />
          </button>
        </header>

        <div class="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          <div
            v-if="catalog.items.value.length"
            role="listbox"
            :aria-label="t(`creator.mediaAsset.library.title.${purpose}`)"
            :aria-multiselectable="multiple"
            class="grid"
            :class="isImageGrid ? 'grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-5' : 'grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'"
          >
            <MediaAssetLibraryOption
              v-for="asset in catalog.items.value"
              :key="asset.id"
              :asset="asset"
              :order="orderOf(asset)"
              :multiple="multiple"
              :used="used.has(asset.id)"
              :blocked="full && !orderOf(asset)"
              @toggle="toggle(asset)"
              @activate="activate(asset)"
            />
          </div>

          <div v-else-if="catalog.pending.value" class="grid min-h-64 place-items-center" aria-live="polite">
            <div class="flex items-center gap-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">
              <span class="size-5 animate-spin rounded-full border-2 border-current border-r-transparent" />
              {{ t('creator.mediaAsset.library.loading') }}
            </div>
          </div>

          <div v-else-if="catalog.error.value" class="grid min-h-64 place-items-center text-center">
            <div>
              <p role="alert" class="text-sm text-[var(--md-sys-color-error)]">{{ t('creator.mediaAsset.library.failed') }}</p>
              <button type="button" class="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-sys-color-secondary-container)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-secondary-container)]" @click="catalog.reload">
                <UIcon name="i-lucide-refresh-cw" class="size-4" />
                {{ t('creator.mediaAsset.library.retry') }}
              </button>
            </div>
          </div>

          <div v-else class="grid min-h-64 place-items-center text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
            <div>
              <UIcon name="i-lucide-library" class="mx-auto mb-3 size-8" />
              <p>{{ t('creator.mediaAsset.library.empty') }}</p>
            </div>
          </div>

          <div v-if="catalog.items.value.length && catalog.hasMore.value" class="flex justify-center py-5">
            <button type="button" data-testid="media-library-load-more" :disabled="catalog.pending.value" class="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--md-sys-color-outline)] px-5 text-sm font-semibold disabled:opacity-50" @click="catalog.loadMore">
              <span v-if="catalog.pending.value" class="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
              <UIcon v-else name="i-lucide-chevron-down" class="size-4" />
              {{ catalog.pending.value ? t('creator.mediaAsset.library.loading') : t('creator.mediaAsset.library.loadMore') }}
            </button>
          </div>
        </div>

        <footer class="flex min-h-16 shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[var(--md-sys-color-outline-variant)] px-4 py-3 sm:px-5">
          <div v-if="multiple" class="mr-auto flex min-w-0 items-center gap-1 text-sm" aria-live="polite">
            <span data-testid="media-library-picked" class="tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ pickedSummary }}</span>
            <button v-if="picked.length" type="button" data-testid="media-library-clear" class="h-8 rounded-full px-3 font-semibold text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-high)]" @click="picked = []">
              {{ t('creator.mediaAsset.library.clear') }}
            </button>
            <span v-if="full" data-testid="media-library-full" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('creator.mediaAsset.library.full') }}</span>
          </div>
          <button type="button" class="h-10 rounded-full px-5 text-sm font-semibold text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-high)]" @click="close">
            {{ t('common.cancel') }}
          </button>
          <button type="button" data-testid="media-library-confirm" :disabled="!picked.length" class="h-10 rounded-full bg-[var(--md-sys-color-primary)] px-5 text-sm font-semibold tabular-nums text-[var(--md-sys-color-on-primary)] disabled:opacity-40" @click="confirm">
            {{ confirmLabel }}
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>
