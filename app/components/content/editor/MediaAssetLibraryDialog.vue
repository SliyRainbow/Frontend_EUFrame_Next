<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useMediaAssetCatalog } from '../../../composables/content/useMediaAssetCatalog'
import type { MediaAssetKind, MediaAssetSummary } from '../../../features/content/model/media-asset'
import MediaAssetPreview from './MediaAssetPreview.vue'

const props = defineProps<{
  open: boolean
  kind: MediaAssetKind
  selected?: MediaAssetSummary | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'select': [asset: MediaAssetSummary]
  'cancel': []
}>()

const { t } = useI18n()
const panel = ref<HTMLElement | null>(null)
const temporary = ref<MediaAssetSummary | null>(null)
const catalog = useMediaAssetCatalog({ kind: computed(() => props.kind) })

function close(): void {
  emit('update:open', false)
  emit('cancel')
}

function confirm(): void {
  if (!temporary.value) return
  emit('select', temporary.value)
  emit('update:open', false)
}

function choose(asset: MediaAssetSummary): void {
  temporary.value = asset
}

function onKeydown(event: KeyboardEvent): void {
  if (props.open && event.key === 'Escape') close()
}

watch(() => props.open, (open) => {
  // immediate 触发也会跑在 SSR 里，document 只在客户端可用
  if (import.meta.server) return
  if (!open) {
    document.body.style.removeProperty('overflow')
    return
  }
  temporary.value = props.selected ?? null
  document.body.style.overflow = 'hidden'
  void catalog.reload()
  void nextTick(() => panel.value?.focus())
}, { immediate: true })

watch(() => props.kind, () => {
  if (!props.open) return
  temporary.value = null
  void catalog.reload()
})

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
      class="fixed inset-0 z-[70] flex items-end bg-slate-950/55 sm:items-center sm:justify-center sm:p-6"
      @click.self="close"
    >
      <section
        ref="panel"
        role="dialog"
        aria-modal="true"
        :aria-label="t('creator.mediaAsset.libraryTitle')"
        tabindex="-1"
        class="flex h-full w-full flex-col overflow-hidden bg-[var(--md-sys-color-surface-container-lowest)] outline-none sm:h-auto sm:max-h-[min(52rem,calc(100vh-3rem))] sm:max-w-5xl sm:rounded-lg"
      >
        <header class="flex min-h-16 items-center justify-between gap-4 border-b border-[var(--md-sys-color-outline-variant)] px-4 sm:px-5">
          <div class="min-w-0">
            <h2 class="truncate text-base font-semibold text-[var(--md-sys-color-on-surface)]">{{ t('creator.mediaAsset.libraryTitle') }}</h2>
            <p class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`creator.mediaAsset.kind.${kind}`) }}</p>
          </div>
          <button type="button" class="grid size-10 shrink-0 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)]" :title="t('common.close')" :aria-label="t('common.close')" @click="close">
            <UIcon name="i-lucide-x" class="size-5" />
          </button>
        </header>

        <div class="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          <div v-if="catalog.items.value.length" role="listbox" :aria-label="t('creator.mediaAsset.libraryTitle')" class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <button
              v-for="asset in catalog.items.value"
              :key="asset.id"
              type="button"
              role="option"
              :aria-selected="temporary?.id === asset.id"
              :data-testid="`media-library-item-${asset.id}`"
              class="min-w-0 overflow-hidden rounded-lg border text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-sys-color-primary)]"
              :class="temporary?.id === asset.id ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]' : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] hover:border-[var(--md-sys-color-outline)]'"
              @click="choose(asset)"
              @dblclick="choose(asset); confirm()"
            >
              <MediaAssetPreview :asset="asset" compact defer />
            </button>
          </div>

          <div v-else-if="catalog.pending.value" class="grid min-h-64 place-items-center" aria-live="polite">
            <div class="flex items-center gap-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">
              <span class="size-5 animate-spin rounded-full border-2 border-current border-r-transparent" />
              {{ t('creator.mediaAsset.libraryLoading') }}
            </div>
          </div>

          <div v-else-if="catalog.error.value" class="grid min-h-64 place-items-center text-center">
            <div>
              <p role="alert" class="text-sm text-[var(--md-sys-color-error)]">{{ t('creator.mediaAsset.libraryFailed') }}</p>
              <button type="button" class="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-sys-color-secondary-container)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-secondary-container)]" @click="catalog.reload">
                <UIcon name="i-lucide-refresh-cw" class="size-4" />
                {{ t('creator.mediaAsset.retry') }}
              </button>
            </div>
          </div>

          <div v-else class="grid min-h-64 place-items-center text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
            <div>
              <UIcon name="i-lucide-library" class="mx-auto mb-3 size-8" />
              <p>{{ t('creator.mediaAsset.libraryEmpty') }}</p>
            </div>
          </div>

          <div v-if="catalog.items.value.length && catalog.hasMore.value" class="flex justify-center py-5">
            <button type="button" data-testid="media-library-load-more" :disabled="catalog.pending.value" class="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--md-sys-color-outline)] px-5 text-sm font-semibold disabled:opacity-50" @click="catalog.loadMore">
              <span v-if="catalog.pending.value" class="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
              <UIcon v-else name="i-lucide-chevron-down" class="size-4" />
              {{ catalog.pending.value ? t('creator.mediaAsset.libraryLoading') : t('creator.mediaAsset.loadMore') }}
            </button>
          </div>
        </div>

        <footer class="flex min-h-16 shrink-0 items-center justify-end gap-2 border-t border-[var(--md-sys-color-outline-variant)] px-4 sm:px-5">
          <button type="button" class="h-10 rounded-full px-5 text-sm font-semibold text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-high)]" @click="close">
            {{ t('common.cancel') }}
          </button>
          <button type="button" data-testid="media-library-confirm" :disabled="!temporary" class="h-10 rounded-full bg-[var(--md-sys-color-primary)] px-5 text-sm font-semibold text-[var(--md-sys-color-on-primary)] disabled:opacity-40" @click="confirm">
            {{ t('creator.mediaAsset.select') }}
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>
