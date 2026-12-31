<script setup lang="ts">
/**
 * 审核工作台右栏「素材」页签内的游戏发行与下载核验组件：
 * 将各发行版本下的站内安装包、外部网盘外链（含提取码一键复制）及附加下载资源统一收口至侧栏检查器，
 * 与下方封面/实机展映媒体自然分区且零重复，保持全站五大内容题型「左栏看前台、右栏验文件」的一致心智。
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useAdminMediaDownload } from '../../../../composables/admin/useAdminMediaDownload'
import { useTablist } from '../../../../composables/ui/useTablist'
import type {
  ArticleTypedContent,
  GameDownloadLink,
  GamePackage,
  GameRelease
} from '../../../../features/content/model/article'
import type { ContentDownloadsView, DownloadPolicy } from '../../../../features/content/model/downloadSettings'
import { linkHost } from '../../../../features/content/model/game'
import type { ReviewMediaItem } from '../../../../features/content/model/review'
import { formatFileSize } from '../../../../utils/fileSize'

type GameContent = Extract<ArticleTypedContent, { kind: 'GAME' }>
type RevisionMark = 'added' | 'modified' | null

const props = withDefaults(defineProps<{
  articleId: string
  content: GameContent
  baseline?: GameContent | null
  downloads?: ContentDownloadsView | null
  media?: ReviewMediaItem[]
  /** 下方同时存在封面/展示媒体列表时展示分组小标题以自然分界 */
  showHeading?: boolean
}>(), {
  baseline: null,
  downloads: null,
  media: () => [],
  showHeading: false
})

const INSPECTOR = 'admin.content.review.inspector'
const PREVIEW = 'admin.content.review.preview'
const { t, te } = useI18n()
const { isDownloading, downloadMediaAsset } = useAdminMediaDownload()

const activeReleaseIndex = ref(0)
const copiedKey = ref('')
let copyTimer: ReturnType<typeof setTimeout> | null = null

const {
  tablistRef: releaseTablistRef,
  tablistAttrs: releaseTablistAttrs,
  tabAttrs: releaseTabAttrs,
  panelAttrs: releasePanelAttrs,
  onKeydown: onReleaseTabKeydown
} = useTablist<number>({
  keys: () => props.content.releases.map((_, idx) => idx),
  activeKey: activeReleaseIndex,
  onSelect: (idx) => {
    activeReleaseIndex.value = idx
  },
  isPanelMounted: idx => props.content.releases.length > 1 && idx === activeReleaseIndex.value
})

onBeforeUnmount(() => {
  if (copyTimer) clearTimeout(copyTimer)
})

const mediaById = computed(() => new Map(props.media.map(item => [item.id, item])))

const downloadPoliciesByAssetId = computed(() => {
  const map = new Map<string, DownloadPolicy>()
  for (const item of props.downloads?.resources ?? []) {
    map.set(item.assetId, item.policy)
  }
  return map
})

const packageAssetIds = computed(() => {
  const ids = new Set<string>()
  for (const release of props.content.releases) {
    for (const item of release.packages) {
      if (item.source.id) ids.add(item.source.id)
    }
  }
  return ids
})

const standaloneDownloads = computed(() => (props.downloads?.resources ?? []).filter(item => (
  !packageAssetIds.value.has(item.assetId) && item.kind !== 'IMAGE'
)))

const baselineReleasesById = computed(() => {
  const map = new Map<string, GameRelease>()
  for (const rel of props.baseline?.releases ?? []) {
    if (rel.id) map.set(rel.id, rel)
  }
  return map
})

function releaseFingerprint(rel: GameRelease): string {
  return JSON.stringify([
    rel.versionName.trim(),
    rel.releaseDate ?? '',
    rel.notes.trim(),
    rel.packages.map(pkg => [pkg.label, pkg.platform, pkg.architecture, pkg.source.id]),
    rel.links.map(lnk => [lnk.label, lnk.platform, lnk.url, lnk.extractionCode ?? '', lnk.downloadPolicy ?? 'ALLOW'])
  ])
}

function releaseMark(rel: GameRelease): RevisionMark {
  if (!props.baseline) return null
  if (!rel.id || !baselineReleasesById.value.has(rel.id)) return 'added'
  const base = baselineReleasesById.value.get(rel.id)!
  return releaseFingerprint(base) === releaseFingerprint(rel) ? null : 'modified'
}

function packageMark(rel: GameRelease, item: GamePackage): RevisionMark {
  if (!props.baseline) return null
  if (!rel.id || !baselineReleasesById.value.has(rel.id)) return 'added'
  const baseRel = baselineReleasesById.value.get(rel.id)!
  const basePkg = item.id
    ? baseRel.packages.find(candidate => candidate.id === item.id)
    : baseRel.packages.find(candidate => candidate.source.id === item.source.id)
  if (!basePkg) return 'added'
  return JSON.stringify([basePkg.label, basePkg.platform, basePkg.architecture, basePkg.source.id])
    === JSON.stringify([item.label, item.platform, item.architecture, item.source.id])
    ? null
    : 'modified'
}

function linkMark(rel: GameRelease, link: GameDownloadLink): RevisionMark {
  if (!props.baseline) return null
  if (!rel.id || !baselineReleasesById.value.has(rel.id)) return 'added'
  const baseRel = baselineReleasesById.value.get(rel.id)!
  const baseLink = link.id
    ? baseRel.links.find(candidate => candidate.id === link.id)
    : baseRel.links.find(candidate => candidate.url === link.url && candidate.label === link.label)
  if (!baseLink) return 'added'
  return JSON.stringify([baseLink.label, baseLink.platform, baseLink.url, baseLink.extractionCode ?? '', baseLink.downloadPolicy ?? 'ALLOW'])
    === JSON.stringify([link.label, link.platform, link.url, link.extractionCode ?? '', link.downloadPolicy ?? 'ALLOW'])
    ? null
    : 'modified'
}

watch(() => [props.articleId, props.content.releases] as const, () => {
  const firstChanged = props.baseline
    ? props.content.releases.findIndex(rel => releaseMark(rel) !== null)
    : -1
  activeReleaseIndex.value = firstChanged >= 0 ? firstChanged : 0
}, { immediate: true })

const activeRelease = computed<GameRelease | null>(() => (
  props.content.releases[activeReleaseIndex.value] ?? props.content.releases[0] ?? null
))

const activeReleaseMark = computed<RevisionMark>(() => (
  activeRelease.value ? releaseMark(activeRelease.value) : null
))

const showSingleReleaseHeader = computed(() => {
  if (props.content.releases.length !== 1 || !activeRelease.value) return false
  return Boolean(
    activeRelease.value.versionName.trim()
    || activeRelease.value.releaseDate
    || activeReleaseMark.value
  )
})

function translated(key: string, fallback: string): string {
  return te(key) ? t(key) : fallback
}

function releaseTabLabel(release: GameRelease, index: number): string {
  return release.versionName.trim() || t(`${PREVIEW}.game.versionFallback`, { number: index + 1 })
}

function platformName(platform: string): string {
  return t(`game.detail.platforms.${platform}`)
}

function packageTitle(item: GamePackage): string {
  const media = mediaById.value.get(item.source.id)
  return item.label || item.fileName || media?.originalFilename || platformName(item.platform)
}

function packageMetaPrefix(item: GamePackage): string {
  const architecture = item.architecture
  const media = mediaById.value.get(item.source.id)
  const size = item.source.byteSize || media?.byteSize || 0
  return [
    platformName(item.platform),
    architecture !== 'ANY' ? architecture.toLowerCase() : '',
    size ? formatFileSize(size) : ''
  ].filter(Boolean).join(' · ')
}

function packageStatus(assetId: string): string {
  return mediaById.value.get(assetId)?.status ?? 'READY'
}

function packageSha256(assetId: string): string {
  return mediaById.value.get(assetId)?.sha256?.trim() ?? ''
}

function canDownloadAsset(assetId: string, fallbackUrl?: string): boolean {
  const media = mediaById.value.get(assetId)
  if (media) return media.status === 'READY'
  return Boolean(assetId && fallbackUrl)
}

function packagePolicy(item: GamePackage): DownloadPolicy {
  return downloadPoliciesByAssetId.value.get(item.source.id) ?? 'ALLOW'
}

function linkPolicy(link: GameDownloadLink): DownloadPolicy {
  return link.downloadPolicy ?? 'ALLOW'
}

function linkHref(link: GameDownloadLink): string {
  return link.url && linkHost(link.url) ? link.url : ''
}

function linkMetaPrefix(link: GameDownloadLink): string {
  return [link.host, platformName(link.platform)].filter(Boolean).join(' · ')
}

async function copyValue(key: string, raw: string | null | undefined) {
  const text = raw?.trim()
  if (!text || typeof navigator === 'undefined' || !navigator.clipboard?.writeText) return
  try {
    await navigator.clipboard.writeText(text)
    copiedKey.value = key
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copiedKey.value = ''
    }, 1800)
  } catch {
    // 浏览器剪贴板受限时静默保留明文展示
  }
}
</script>

<!-- Material Web components expose native named slots. -->
<template>
  <section class="deliverables" data-testid="inspector-game-deliverables">
    <h4 v-if="showHeading" class="deliverables__heading">
      {{ t(`${INSPECTOR}.media.deliverablesHeading`) }}
    </h4>

    <!-- 多发行版本紧凑胶囊切换栏 -->
    <div
      v-if="content.releases.length > 1"
      ref="releaseTablistRef"
      v-bind="releaseTablistAttrs"
      class="deliverables__version-tabs"
      :aria-label="t(`${INSPECTOR}.media.deliverablesHeading`)"
      data-testid="review-game-version-tabs"
      @keydown="onReleaseTabKeydown"
    >
      <component
        :is="idx === activeReleaseIndex ? 'md-filled-tonal-button' : 'md-text-button'"
        v-for="(rel, idx) in content.releases"
        :key="rel.id || `rel-${idx}`"
        type="button"
        v-bind="releaseTabAttrs(idx)"
        class="deliverables__version-tab"
        :data-testid="`review-game-release-tab-${idx}`"
        @click="activeReleaseIndex = idx"
      >
        <span>{{ releaseTabLabel(rel, idx) }}</span>
        <span v-if="releaseMark(rel)" class="deliverables__tab-dot" :title="t(`${PREVIEW}.game.marks.${releaseMark(rel)}`)" />
      </component>
    </div>

    <div
      v-if="activeRelease"
      :key="`rel-${activeRelease.id || activeReleaseIndex}`"
      v-bind="content.releases.length > 1 ? releasePanelAttrs() : undefined"
      class="deliverables__pane ui-pane-in"
    >
      <div
        v-if="showSingleReleaseHeader || (content.releases.length > 1 && (activeRelease.releaseDate || activeReleaseMark))"
        class="deliverables__version-meta"
      >
        <span v-if="content.releases.length === 1 && activeRelease.versionName.trim()" class="deliverables__version-pill">
          {{ activeRelease.versionName.trim() }}
        </span>
        <span v-if="activeReleaseMark" class="deliverables__mark">
          {{ t(`${PREVIEW}.game.marks.${activeReleaseMark}`) }}
        </span>
        <span v-if="activeRelease.releaseDate" class="deliverables__date">
          {{ activeRelease.releaseDate }}
        </span>
      </div>

      <p v-if="activeRelease.notes.trim()" class="deliverables__notes">
        {{ activeRelease.notes.trim() }}
      </p>

      <ul v-if="activeRelease.packages.length || activeRelease.links.length" class="deliverables__list">
        <li
          v-for="item in activeRelease.packages"
          :key="item.id || item.source.id"
          :data-testid="`review-game-package-${item.source.id}`"
        >
          <div class="deliverables__icon">
            <UIcon name="i-lucide-package" class="size-4" />
          </div>
          <div class="min-w-0 flex-1">
            <div class="deliverables__title-row">
              <strong class="deliverables__title" :title="packageTitle(item)">{{ packageTitle(item) }}</strong>
              <span v-if="packageMark(activeRelease, item)" class="deliverables__mark">
                {{ t(`${PREVIEW}.game.marks.${packageMark(activeRelease, item)}`) }}
              </span>
            </div>
            <p class="deliverables__meta">
              <template v-if="packageMetaPrefix(item)">
                {{ packageMetaPrefix(item) }} ·
              </template>
              <template v-if="packageStatus(item.source.id) !== 'READY'">
                <em class="deliverables__status--error">
                  {{ translated(`${INSPECTOR}.mediaStatus.${packageStatus(item.source.id)}`, packageStatus(item.source.id)) }}
                </em>
                ·
              </template>
              <em
                :data-testid="`review-game-package-policy-${item.source.id}`"
                :class="['deliverables__policy', { 'deliverables__policy--restricted': packagePolicy(item) !== 'ALLOW' }]"
              >
                {{ t(`download.settings.policies.${packagePolicy(item)}`) }}
              </em>
            </p>
          </div>
          <div class="deliverables__actions">
            <md-icon-button
              v-if="packageSha256(item.source.id)"
              type="button"
              class="deliverables__action-btn"
              :data-testid="`review-game-package-hash-${item.source.id}`"
              :aria-label="t(`${INSPECTOR}.media.copyHash`)"
              :title="`${t(`${INSPECTOR}.media.copyHash`)} · ${packageSha256(item.source.id).slice(0, 12)}…`"
              @click="copyValue(`hash-${item.source.id}`, packageSha256(item.source.id))"
            >
              <UIcon :name="copiedKey === `hash-${item.source.id}` ? 'i-lucide-check' : 'i-lucide-fingerprint'" class="size-4" />
            </md-icon-button>
            <md-icon-button
              v-if="canDownloadAsset(item.source.id, item.source.url)"
              type="button"
              class="deliverables__action-btn"
              :data-testid="`review-media-download-${item.source.id}`"
              :aria-label="t(`${INSPECTOR}.media.download`)"
              :title="t(`${INSPECTOR}.media.download`)"
              :disabled="isDownloading(item.source.id) || undefined"
              @click="downloadMediaAsset(item.source.id, articleId)"
            >
              <UIcon
                :name="isDownloading(item.source.id) ? 'i-lucide-loader-circle' : 'i-lucide-download'"
                :class="['size-4', { 'animate-spin': isDownloading(item.source.id) }]"
              />
            </md-icon-button>
          </div>
        </li>

        <li
          v-for="link in activeRelease.links"
          :key="link.id || `${link.label}-${link.url}`"
          class="deliverables__item--link"
          :data-testid="`review-game-link-${link.position}`"
        >
          <div class="deliverables__icon deliverables__icon--link">
            <UIcon name="i-lucide-cloud-download" class="size-4" />
          </div>
          <div class="min-w-0 flex-1">
            <div class="deliverables__title-row">
              <strong class="deliverables__title" :title="link.label">{{ link.label }}</strong>
              <span v-if="link.extractionCode" class="deliverables__code-chip">
                {{ t(`${PREVIEW}.game.extractionCode`, { code: link.extractionCode }) }}
              </span>
              <span v-if="linkMark(activeRelease, link)" class="deliverables__mark">
                {{ t(`${PREVIEW}.game.marks.${linkMark(activeRelease, link)}`) }}
              </span>
            </div>
            <p class="deliverables__meta">
              <template v-if="linkMetaPrefix(link)">
                {{ linkMetaPrefix(link) }} ·
              </template>
              <em
                :data-testid="`review-game-link-policy-${link.position}`"
                :class="['deliverables__policy', { 'deliverables__policy--restricted': linkPolicy(link) !== 'ALLOW' }]"
              >
                {{ t(`download.settings.policies.${linkPolicy(link)}`) }}
              </em>
            </p>
            <a
              v-if="linkHref(link)"
              :href="linkHref(link)"
              target="_blank"
              rel="noopener noreferrer nofollow"
              referrerpolicy="no-referrer"
              class="deliverables__url"
              :title="link.url ?? undefined"
            >{{ link.url }}</a>
            <span v-else class="deliverables__url">{{ link.url || '—' }}</span>
          </div>
          <div v-if="link.extractionCode" class="deliverables__actions">
            <md-icon-button
              type="button"
              class="deliverables__action-btn"
              :data-testid="`review-game-link-copy-${link.position}`"
              :aria-label="t(`${INSPECTOR}.media.copyCode`)"
              :title="t(`${INSPECTOR}.media.copyCode`)"
              @click="copyValue(`code-${link.id || link.position}`, link.extractionCode)"
            >
              <UIcon
                :name="copiedKey === `code-${link.id || link.position}` ? 'i-lucide-check' : 'i-lucide-copy'"
                class="size-4"
              />
            </md-icon-button>
          </div>
        </li>
      </ul>
    </div>

    <ul v-if="standaloneDownloads.length" class="deliverables__list" data-testid="review-game-extra-downloads">
      <li
        v-for="extra in standaloneDownloads"
        :key="extra.assetId"
        :data-testid="`review-game-extra-${extra.assetId}`"
      >
        <div class="deliverables__icon">
          <UIcon name="i-lucide-paperclip" class="size-4" />
        </div>
        <div class="min-w-0 flex-1">
          <strong class="deliverables__title" :title="extra.filename || `#${extra.assetId}`">
            {{ extra.filename || mediaById.get(extra.assetId)?.originalFilename || `#${extra.assetId}` }}
          </strong>
          <p class="deliverables__meta">
            {{ t(`${PREVIEW}.game.extraDownloads`) }}
            <template v-if="extra.byteSize || mediaById.get(extra.assetId)?.byteSize">
              · {{ formatFileSize(extra.byteSize || mediaById.get(extra.assetId)?.byteSize || 0) }}
            </template>
            <template v-if="packageStatus(extra.assetId) !== 'READY'">
              ·
              <em class="deliverables__status--error">
                {{ translated(`${INSPECTOR}.mediaStatus.${packageStatus(extra.assetId)}`, packageStatus(extra.assetId)) }}
              </em>
            </template>
            ·
            <em :class="['deliverables__policy', { 'deliverables__policy--restricted': extra.policy !== 'ALLOW' }]">
              {{ t(`download.settings.policies.${extra.policy}`) }}
            </em>
          </p>
        </div>
        <div class="deliverables__actions">
          <md-icon-button
            v-if="packageSha256(extra.assetId)"
            type="button"
            class="deliverables__action-btn"
            :aria-label="t(`${INSPECTOR}.media.copyHash`)"
            :title="`${t(`${INSPECTOR}.media.copyHash`)} · ${packageSha256(extra.assetId).slice(0, 12)}…`"
            @click="copyValue(`hash-${extra.assetId}`, packageSha256(extra.assetId))"
          >
            <UIcon :name="copiedKey === `hash-${extra.assetId}` ? 'i-lucide-check' : 'i-lucide-fingerprint'" class="size-4" />
          </md-icon-button>
          <md-icon-button
            v-if="canDownloadAsset(extra.assetId)"
            type="button"
            class="deliverables__action-btn"
            :data-testid="`review-media-download-${extra.assetId}`"
            :aria-label="t(`${INSPECTOR}.media.download`)"
            :title="t(`${INSPECTOR}.media.download`)"
            :disabled="isDownloading(extra.assetId) || undefined"
            @click="downloadMediaAsset(extra.assetId, articleId)"
          >
            <UIcon
              :name="isDownloading(extra.assetId) ? 'i-lucide-loader-circle' : 'i-lucide-download'"
              :class="['size-4', { 'animate-spin': isDownloading(extra.assetId) }]"
            />
          </md-icon-button>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.deliverables {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  gap: 8px;
  margin-top: 2px;
}

.deliverables__heading {
  margin: 0;
  font-size: 11px;
  font-weight: 700;
  color: var(--md-sys-color-on-surface-variant);
}

.deliverables__version-tabs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  padding: 3px;
  border-radius: 12px;
  background: var(--md-sys-color-surface-container);
}

.deliverables__version-tab {
  min-width: 0;
  --md-filled-tonal-button-container-height: 28px;
  --md-text-button-container-height: 28px;
  --md-filled-tonal-button-container-shape: 9px;
  --md-text-button-container-shape: 9px;
  --md-filled-tonal-button-label-text-size: 11.5px;
  --md-text-button-label-text-size: 11.5px;
  --md-filled-tonal-button-leading-space: 10px;
  --md-filled-tonal-button-trailing-space: 10px;
  --md-text-button-leading-space: 9px;
  --md-text-button-trailing-space: 9px;
}

.deliverables__tab-dot {
  display: inline-block;
  width: 5px;
  height: 5px;
  margin-left: 4px;
  border-radius: 50%;
  background: var(--md-sys-color-primary);
  vertical-align: middle;
}

.deliverables__pane {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  gap: 6px;
}

.deliverables__version-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.deliverables__version-pill {
  display: inline-flex;
  align-items: center;
  border-radius: 9999px;
  padding: 1px 8px;
  font-size: 11px;
  font-weight: 700;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.deliverables__date {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--md-sys-color-on-surface-variant);
}

.deliverables__notes {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--md-sys-color-on-surface-variant);
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.deliverables__list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.deliverables__list li {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 12px;
  background: var(--md-sys-color-surface-container);
}

.deliverables__list li.deliverables__item--link {
  align-items: flex-start;
}

.deliverables__icon {
  display: inline-flex;
  width: 32px;
  height: 32px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.deliverables__icon--link {
  margin-top: 1px;
  color: var(--md-sys-color-on-tertiary-container);
  background: var(--md-sys-color-tertiary-container);
}

.deliverables__title-row {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
}

.deliverables__title {
  display: block;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--md-sys-color-on-surface);
  font-size: 12px;
  font-weight: 600;
}

.deliverables__mark {
  display: inline-flex;
  align-items: center;
  border-radius: 9999px;
  padding: 0 6px;
  font-size: 10px;
  font-weight: 700;
  color: var(--md-sys-color-on-primary-container);
  background: var(--md-sys-color-primary-container);
}

.deliverables__code-chip {
  display: inline-flex;
  align-items: center;
  border-radius: 6px;
  padding: 0 6px;
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 10.5px;
  font-weight: 600;
  color: var(--md-sys-color-on-tertiary-container);
  background: var(--md-sys-color-tertiary-container);
}

.deliverables__meta {
  display: block;
  margin: 2px 0 0;
  line-height: 1.45;
  overflow-wrap: anywhere;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11px;
}

.deliverables__meta em {
  font-style: normal;
}

.deliverables__url {
  display: block;
  margin-top: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  color: var(--md-sys-color-primary);
  text-decoration: none;
}

.deliverables__url:hover {
  text-decoration: underline;
}

.deliverables__actions {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 2px;
}

.deliverables__action-btn {
  --md-icon-button-state-layer-height: 32px;
  --md-icon-button-state-layer-width: 32px;
}

.deliverables__status--error {
  color: var(--md-sys-color-error);
  font-weight: 700;
}

.deliverables__policy {
  color: var(--md-sys-color-on-surface-variant);
}

.deliverables__policy--restricted {
  color: var(--md-sys-color-primary);
  font-weight: 600;
}
</style>
