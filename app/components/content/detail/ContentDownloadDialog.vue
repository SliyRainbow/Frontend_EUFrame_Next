<script setup lang="ts">
/**
 * 站内通用下载弹窗：把一篇内容的可下载资源按分组列出，用户勾选后逐个下载。
 * 视频/音乐/图集/文学/游戏详情页共用；调用方只负责把清单 open 进来并处理 @download。
 * 默认勾选主媒介分组（第一组），附属资源（封面/字幕/歌词）默认不选。
 * 游戏按版本分组：文件标出平台与架构，网盘链接不能勾选下载——点「获取链接」由页面换取地址与提取码（@reveal-link）。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type {
  DownloadLink,
  DownloadResource,
  DownloadResourceGroup,
  DownloadResourceKind,
  RevealedDownloadLink
} from '../../../features/content/model/content-download'
import { linkHost } from '../../../features/content/model/game'

const props = withDefaults(defineProps<{
  open: boolean
  groups: DownloadResourceGroup[]
  downloading?: boolean
  /** 已换到的网盘地址与提取码，按链接 id */
  revealed?: Readonly<Record<string, RevealedDownloadLink>>
  /** 正在换取的链接 id */
  pendingLinkId?: string | null
}>(), { downloading: false, revealed: () => ({}), pendingLinkId: null })

const emit = defineEmits<{
  (e: 'download', resources: DownloadResource[]): void
  (e: 'reveal-link', linkId: string): void
  (e: 'copy-code', code: string): void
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
const selectable = computed(() => allResources.value.filter(resource => resource.allowed !== false))
const hasLinks = computed(() => props.groups.some(group => group.links?.length))
const selectedResources = computed(() => selectable.value.filter(resource => selected.value.has(resource.key)))
const selectedCount = computed(() => selectedResources.value.length)
const allSelected = computed(() => selectable.value.length > 0 && selectedCount.value === selectable.value.length)
/** 游戏包和网盘里的东西下载下来是要运行的 */
const runsFiles = computed(() => hasLinks.value || allResources.value.some(resource => resource.kind === 'archive'))

/** 主媒介分组默认全选；它是不同平台的游戏包时互为替代（Windows 版、Mac 版），留给读者自己选 */
function primarySelection(): Set<string> {
  const primary = (props.groups[0]?.resources ?? []).filter(resource => resource.allowed !== false)
  if (primary.some(resource => resource.ebook)) return new Set(primary.filter(resource => resource.ebook?.format === 'EPUB').map(resource => resource.key))
  const platforms = new Set(primary.map(resource => resource.platform).filter(platform => platform && platform !== 'OTHER'))
  return new Set(platforms.size > 1 ? [] : primary.map(resource => resource.key))
}

// 每次打开都把选择重置为「仅第一组（主媒介）」，避免残留上次选择，也避免默认全选把附属资源一起拉下来。
// immediate：以 open=true 直接挂载时也要完成初始化（否则首次打开不预选）。
watch([() => props.open, () => props.groups], ([open]) => {
  if (open) selected.value = primarySelection()
}, { immediate: true })

function toggle(resource: DownloadResource) {
  if (resource.allowed === false) return
  const next = new Set(selected.value)
  if (next.has(resource.key)) next.delete(resource.key)
  else next.add(resource.key)
  selected.value = next
}

function toggleAll() {
  selected.value = allSelected.value ? new Set() : new Set(selectable.value.map(resource => resource.key))
}

function resourceLabel(resource: DownloadResource): string {
  return resource.labelText || t(resource.labelKey)
}

/** 平台与架构：「其他平台」「不区分」不写 */
function targetText(platform?: string, architecture?: string): string {
  return [
    platform && platform !== 'OTHER' ? t(`game.detail.platforms.${platform}`) : '',
    architecture && architecture !== 'ANY' ? architecture.toLowerCase() : ''
  ].filter(Boolean).join(' · ')
}

function linkMeta(link: DownloadLink): string {
  return [link.destination, targetText(link.platform)].filter(Boolean).join(' · ')
}

/** 后端已校验过域名；这里再确认一次是 https，才绑定到 href */
function revealedHref(linkId: string): string {
  const url = props.revealed[linkId]?.url ?? ''
  return linkHost(url) ? url : ''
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
    <!-- 遮罩与 ModalDialog 一致：z-[60]（Nuxt 服务端渲染把 Teleport to="body" 放在 #__nuxt 前面，同为 z-50 时侧栏会压在遮罩上）；
         用黑色（主题把 slate-950 映射成 on-surface，暗色下会变成一层浅色蒙层） -->
    <div
      v-if="open"
      data-testid="content-download-dialog"
      class="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      @click.self="emit('close')"
    >
      <div class="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface)] shadow-xl">
        <header class="flex items-center justify-between gap-3 px-5 pt-5">
          <h2 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">{{ t('download.dialog.title') }}</h2>
          <md-text-button
            v-if="selectable.length"
            type="button"
            data-testid="download-toggle-all"
            class="download-compact shrink-0"
            @click="toggleAll"
          >
            {{ allSelected ? t('download.dialog.selectNone') : t('download.dialog.selectAll') }}
          </md-text-button>
        </header>

        <div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <p v-if="allResources.some(resource => resource.ebook)" class="mb-4 text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">{{ t('download.ebook.notice') }}</p>
          <p v-if="!allResources.length && !hasLinks" data-testid="download-empty" class="py-8 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('download.dialog.empty') }}
          </p>

          <section v-for="group in groups" :key="group.key" :data-testid="`download-group-${group.key}`" class="mb-4 last:mb-0">
            <h3 class="mb-2 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">{{ group.labelText || t(group.labelKey) }}</h3>
            <ul class="space-y-1.5">
              <li v-for="resource in group.resources" :key="resource.key">
                <button
                  type="button"
                  data-testid="download-resource-row"
                  :aria-pressed="selected.has(resource.key)"
                  :disabled="resource.allowed === false"
                  class="relative flex w-full items-center gap-3 overflow-hidden rounded-[var(--md-sys-shape-large)] px-3 py-2.5 text-left transition-colors"
                  :class="selected.has(resource.key)
                    ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                    : 'bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)]'"
                  @click="toggle(resource)"
                >
                  <md-ripple />
                  <span
                    class="grid size-5 shrink-0 place-items-center rounded-md border transition-colors"
                    :class="selected.has(resource.key)
                      ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                      : 'border-[var(--md-sys-color-outline)]'"
                  >
                    <UIcon v-if="selected.has(resource.key)" name="i-lucide-check" class="size-3.5" />
                  </span>
                  <UIcon :name="KIND_ICON[resource.kind]" class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-sm" :title="resourceLabel(resource)">{{ resourceLabel(resource) }}</span>
                    <span v-if="resource.policy && (resource.policy !== 'ALLOW' || resource.allowed === false)" class="mt-1 block text-xs opacity-75">{{ t(`download.settings.policies.${resource.policy}`) }}</span>
                    <span v-if="targetText(resource.platform, resource.architecture)" data-testid="download-resource-target" class="mt-0.5 block truncate text-xs opacity-75">
                      {{ targetText(resource.platform, resource.architecture) }}
                    </span>
                  </span>
                  <span v-if="formatBytes(resource.byteSize)" class="shrink-0 text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ formatBytes(resource.byteSize) }}</span>
                </button>
              </li>

              <li
                v-for="link in group.links ?? []"
                :key="`link-${link.id}`"
                :data-testid="`download-link-${link.id}`"
                class="flex flex-wrap items-center gap-3 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)] px-3 py-2.5 text-[var(--md-sys-color-on-surface)]"
              >
                <UIcon name="i-lucide-cloud-download" class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-sm" :title="link.label">{{ link.label }}</span>
                  <span v-if="linkMeta(link)" class="mt-0.5 block truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ linkMeta(link) }}</span>
                </span>

                <!-- 换到的提取码与「打开链接」另起一行，不挤掉链接去向 -->
                <div v-if="revealed[link.id]" class="flex w-full flex-wrap items-center justify-end gap-2">
                  <span v-if="revealed[link.id]?.extractionCode" :data-testid="`download-link-code-${link.id}`" class="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] pl-3 pr-1 text-xs">
                    <span class="text-[var(--md-sys-color-on-surface-variant)]">{{ t('download.links.extractionCode') }}</span>
                    <span class="font-mono font-semibold">{{ revealed[link.id]?.extractionCode }}</span>
                    <md-icon-button
                      :data-testid="`download-link-copy-${link.id}`"
                      type="button"
                      class="download-copy"
                      :aria-label="t('download.links.copyCode')"
                      :title="t('download.links.copyCode')"
                      @click="emit('copy-code', revealed[link.id]?.extractionCode ?? '')"
                    >
                      <UIcon name="i-lucide-copy" class="size-3.5" />
                    </md-icon-button>
                  </span>
                  <a
                    v-if="revealedHref(link.id)"
                    :data-testid="`download-link-open-${link.id}`"
                    :href="revealedHref(link.id)"
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    referrerpolicy="no-referrer"
                    class="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-primary)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-primary)]"
                    :title="revealedHref(link.id)"
                  >
                    <UIcon name="i-lucide-external-link" class="size-3.5" />
                    {{ t('download.links.open') }}
                  </a>
                </div>
                <md-filled-tonal-button
                  v-else
                  :data-testid="`download-link-reveal-${link.id}`"
                  type="button"
                  class="download-compact shrink-0"
                  :disabled="pendingLinkId !== null || link.downloadPolicy === 'DISABLED'"
                  :aria-label="t('download.links.revealNamed', { name: link.label })"
                  @click="emit('reveal-link', link.id)"
                >
                  <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- the Material Web custom element reads the native slot. -->
                  <UIcon slot="icon" :name="pendingLinkId === link.id ? 'i-lucide-loader-circle' : 'i-lucide-link'" class="size-4" :class="{ 'animate-spin': pendingLinkId === link.id }" />
                  {{ link.downloadPolicy && link.downloadPolicy !== 'ALLOW' ? t(`download.settings.policies.${link.downloadPolicy}`) : t('download.links.reveal') }}
                </md-filled-tonal-button>
              </li>
            </ul>

            <details v-if="group.notes" :data-testid="`download-notes-${group.key}`" class="group mt-2">
              <summary class="inline-flex cursor-pointer list-none items-center gap-1 text-xs font-medium text-[var(--md-sys-color-primary)]">
                <UIcon name="i-lucide-chevron-down" class="size-3.5 transition-transform group-open:rotate-180" />
                {{ t('download.dialog.notes') }}
              </summary>
              <p class="mt-1.5 whitespace-pre-line break-words text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">{{ group.notes }}</p>
            </details>
          </section>

          <p v-if="runsFiles" data-testid="download-notice" class="mt-4 flex items-start gap-2 text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">
            <UIcon name="i-lucide-shield-alert" class="mt-0.5 size-4 shrink-0" />
            {{ t('download.dialog.notice') }}
          </p>
        </div>

        <footer class="flex items-center justify-between gap-2 border-t border-[var(--md-sys-color-outline-variant)] px-5 py-4">
          <span v-if="allResources.length" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('download.dialog.selectedCount', { count: selectedCount }) }}</span>
          <div class="ml-auto flex items-center gap-2">
            <md-text-button
              type="button"
              data-testid="download-cancel"
              class="download-action"
              @click="emit('close')"
            >
              {{ allResources.length ? t('download.dialog.cancel') : t('download.dialog.close') }}
            </md-text-button>
            <!-- 只有网盘链接时没有可勾选的文件，不给「下载所选」 -->
            <md-filled-button
              v-if="allResources.length"
              type="button"
              data-testid="download-confirm"
              class="download-action"
              :disabled="!selectedCount || downloading"
              @click="confirm"
            >
              <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- the Material Web custom element reads the native slot. -->
              <UIcon slot="icon" :name="downloading ? 'i-lucide-loader-circle' : 'i-lucide-download'" class="size-4" :class="downloading ? 'animate-spin' : ''" />
              {{ downloading ? t('download.dialog.downloading') : t('download.dialog.confirm') }}
            </md-filled-button>
          </div>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
md-ripple {
  position: absolute;
  inset: 0;
}

/* 弹窗里都是小号按钮：行内动作 28px、底部操作 36px，跟原来的尺寸对齐 */
.download-compact {
  --md-text-button-container-height: 1.75rem;
  --md-text-button-label-text-size: 0.75rem;
  --md-filled-tonal-button-container-height: 2rem;
  --md-filled-tonal-button-label-text-size: 0.75rem;
}

.download-action {
  --md-text-button-container-height: 2.25rem;
  --md-filled-button-container-height: 2.25rem;
}

/* 提取码后面的复制按钮：24px 的状态层，不把那一枚小胶囊撑高 */
.download-copy {
  --md-icon-button-icon-size: 0.875rem;
  --md-icon-button-state-layer-width: 1.5rem;
  --md-icon-button-state-layer-height: 1.5rem;
}
</style>
