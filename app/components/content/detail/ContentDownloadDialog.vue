<script setup lang="ts">
/**
 * 站内通用下载弹窗：把一篇内容的可下载资源按分组列出，用户勾选后逐个下载。
 * 视频/音乐/图集/文学/游戏详情页共用；调用方只负责把清单 open 进来并处理 @download。
 * 默认勾选主媒介分组（第一组），附属资源（封面/字幕/歌词）默认不选。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { DownloadResource, DownloadResourceGroup, DownloadResourceKind } from '../../../features/content/model/content-download'

const props = defineProps<{
  open: boolean
  groups: DownloadResourceGroup[]
  downloading?: boolean
}>()

const emit = defineEmits<{
  (e: 'download', resources: DownloadResource[]): void
  (e: 'close'): void
}>()

const { t } = useI18n()

const KIND_ICON: Record<DownloadResourceKind, string> = {
  video: 'i-lucide-clapperboard',
  audio: 'i-lucide-music',
  image: 'i-lucide-image',
  subtitle: 'i-lucide-captions',
  lyrics: 'i-lucide-file-text',
  archive: 'i-lucide-package',
  document: 'i-lucide-book-open'
}

const selected = ref<Set<string>>(new Set())

const allResources = computed(() => props.groups.flatMap(group => group.resources))
const selectedResources = computed(() => allResources.value.filter(resource => selected.value.has(resource.key)))
const selectedCount = computed(() => selectedResources.value.length)
const allSelected = computed(() => allResources.value.length > 0 && selectedCount.value === allResources.value.length)

// 每次打开都把选择重置为「仅第一组（主媒介）」，避免残留上次选择，也避免默认全选把附属资源一起拉下来。
// immediate：以 open=true 直接挂载时也要完成初始化（否则首次打开不预选）。
watch(() => props.open, (open) => {
  if (open) selected.value = new Set((props.groups[0]?.resources ?? []).map(resource => resource.key))
}, { immediate: true })

function toggle(resource: DownloadResource) {
  const next = new Set(selected.value)
  if (next.has(resource.key)) next.delete(resource.key)
  else next.add(resource.key)
  selected.value = next
}

function toggleAll() {
  selected.value = allSelected.value ? new Set() : new Set(allResources.value.map(resource => resource.key))
}

function resourceLabel(resource: DownloadResource): string {
  return resource.labelText || t(resource.labelKey)
}

function formatBytes(value: number): string {
  if (!value || value < 0) return ''
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1)
  return `${(value / 1024 ** index).toFixed(index > 1 ? 1 : 0)} ${units[index]}`
}

function confirm() {
  if (!selectedCount.value || props.downloading) return
  emit('download', selectedResources.value)
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      data-testid="content-download-dialog"
      class="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4"
      role="dialog"
      aria-modal="true"
      @click.self="emit('close')"
    >
      <div class="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface)] shadow-xl">
        <header class="flex items-center justify-between gap-3 px-5 pt-5">
          <h2 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">{{ t('download.dialog.title') }}</h2>
          <button
            v-if="allResources.length"
            type="button"
            data-testid="download-toggle-all"
            class="shrink-0 rounded-full px-3 py-1 text-xs font-medium text-[var(--md-sys-color-primary)] transition-colors hover:bg-[var(--md-sys-color-surface-container-high)]"
            @click="toggleAll"
          >
            {{ allSelected ? t('download.dialog.selectNone') : t('download.dialog.selectAll') }}
          </button>
        </header>

        <div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <p v-if="!allResources.length" data-testid="download-empty" class="py-8 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('download.dialog.empty') }}
          </p>

          <section v-for="group in groups" :key="group.key" class="mb-4 last:mb-0">
            <h3 class="mb-2 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">{{ t(group.labelKey) }}</h3>
            <ul class="space-y-1.5">
              <li v-for="resource in group.resources" :key="resource.key">
                <button
                  type="button"
                  data-testid="download-resource-row"
                  :aria-pressed="selected.has(resource.key)"
                  class="flex w-full items-center gap-3 rounded-[var(--md-sys-shape-large)] px-3 py-2.5 text-left transition-colors"
                  :class="selected.has(resource.key)
                    ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                    : 'bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)]'"
                  @click="toggle(resource)"
                >
                  <span
                    class="grid size-5 shrink-0 place-items-center rounded-md border transition-colors"
                    :class="selected.has(resource.key)
                      ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                      : 'border-[var(--md-sys-color-outline)]'"
                  >
                    <UIcon v-if="selected.has(resource.key)" name="i-lucide-check" class="size-3.5" />
                  </span>
                  <UIcon :name="KIND_ICON[resource.kind]" class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
                  <span class="min-w-0 flex-1 truncate text-sm">{{ resourceLabel(resource) }}</span>
                  <span v-if="formatBytes(resource.byteSize)" class="shrink-0 text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ formatBytes(resource.byteSize) }}</span>
                </button>
              </li>
            </ul>
          </section>
        </div>

        <footer class="flex items-center justify-between gap-2 border-t border-[var(--md-sys-color-outline-variant)] px-5 py-4">
          <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('download.dialog.selectedCount', { count: selectedCount }) }}</span>
          <div class="flex items-center gap-2">
            <button
              type="button"
              data-testid="download-cancel"
              class="h-9 rounded-full px-4 text-sm text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-high)]"
              @click="emit('close')"
            >
              {{ t('download.dialog.cancel') }}
            </button>
            <button
              type="button"
              data-testid="download-confirm"
              :disabled="!selectedCount || downloading"
              class="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-primary)] px-5 text-sm font-medium text-[var(--md-sys-color-on-primary)] transition-opacity hover:opacity-90 disabled:opacity-50"
              @click="confirm"
            >
              <UIcon :name="downloading ? 'i-lucide-loader-circle' : 'i-lucide-download'" class="size-4" :class="downloading ? 'animate-spin' : ''" />
              {{ downloading ? t('download.dialog.downloading') : t('download.dialog.confirm') }}
            </button>
          </div>
        </footer>
      </div>
    </div>
  </Teleport>
</template>
