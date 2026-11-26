<script setup lang="ts">
/**
 * 审核台左栏游戏特色舞台——版本与下载资源核验面板：
 * 1. 游戏开发团队、引擎、首发日期及支持平台已统一归入右栏「作品信息」卡片；
 * 2. 左栏顶部作为独立一级区块展示各发行版本下的站内安装包、外部网盘完整链接/提取码、附加下载文件及展示媒体；
 * 3. 每个站内资源包与网盘链接同步标注作者配置的下载门槛（允许下载 / 禁止下载 / 登录后下载 / 评论后下载 / 有效通行证可下载）。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { ArticleTypedContent, GameDownloadLink, GamePackage } from '../../../../features/content/model/content-article'
import type { ContentDownloadsView, DownloadPolicy } from '../../../../features/content/model/content-download-settings'
import { linkHost } from '../../../../features/content/model/game'
import { formatFileSize } from '../../../../utils/file-size'
import { safeImageUrl } from '../../../../utils/safe-url'

const props = withDefaults(defineProps<{
  content: Extract<ArticleTypedContent, { kind: 'GAME' }>
  downloads?: ContentDownloadsView | null
}>(), {
  downloads: null
})

const PREVIEW = 'admin.content.review.preview'
const { t } = useI18n()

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

/** 独立附加在资源下载区的其他下载文件（排除已列在发行版本内的安装包与封面图片） */
const standaloneDownloads = computed(() => (props.downloads?.resources ?? []).filter(item => (
  !packageAssetIds.value.has(item.assetId) && item.kind !== 'IMAGE'
)))

const showcaseMedia = computed(() => props.content.media ?? [])

const resourceTotals = computed(() => {
  let packages = 0
  let links = 0
  for (const release of props.content.releases) {
    packages += release.packages.length
    links += release.links.length
  }
  return { releases: props.content.releases.length, packages, links }
})

function platformName(platform: string): string {
  return t(`game.detail.platforms.${platform}`)
}

function packageTitle(item: GamePackage): string {
  return item.label || item.fileName || platformName(item.platform)
}

function packageMeta(item: GamePackage): string {
  const architecture = item.architecture
  return [
    platformName(item.platform),
    architecture !== 'ANY' ? architecture.toLowerCase() : '',
    item.source.byteSize ? formatFileSize(item.source.byteSize) : '',
    item.label && item.fileName ? item.fileName : ''
  ].filter(Boolean).join(' · ')
}

function packagePolicy(item: GamePackage): DownloadPolicy {
  return downloadPoliciesByAssetId.value.get(item.source.id) ?? 'ALLOW'
}

function linkPolicy(link: GameDownloadLink): DownloadPolicy {
  return link.downloadPolicy ?? 'ALLOW'
}

function policyLabel(policy: DownloadPolicy): string {
  return t(`download.settings.policies.${policy}`)
}

function policyIcon(policy: DownloadPolicy): string {
  if (policy === 'DISABLED') return 'i-lucide-ban'
  if (policy === 'ALLOW') return 'i-lucide-check'
  return 'i-lucide-lock'
}

/** 后端已校验白名单域名；前端再次确认是合法 https 地址后才渲染为可点击链接 */
function linkHref(link: GameDownloadLink): string {
  return link.url && linkHost(link.url) ? link.url : ''
}

function assetDownloadHref(assetId: string): string {
  return `/api/content/media-assets/${encodeURIComponent(assetId)}/content`
}
</script>

<template>
  <section data-testid="review-game-preview" class="review-game">
    <header class="review-game__header">
      <div class="review-game__heading">
        <span class="review-game__icon"><UIcon name="i-lucide-gamepad-2" class="size-4" /></span>
        <div>
          <h3>{{ t(`${PREVIEW}.game.releasesHeading`) }}</h3>
          <p>{{ t(`${PREVIEW}.game.releasesSummary`, resourceTotals) }}</p>
        </div>
      </div>
    </header>

    <div v-if="!content.releases.length && !standaloneDownloads.length" class="review-unavailable">
      <UIcon name="i-lucide-package-x" /><span>{{ t(`${PREVIEW}.game.empty`) }}</span>
    </div>

    <article
      v-for="(release, index) in content.releases"
      :key="release.id || `new-${index}`"
      class="review-game__release"
    >
      <header class="review-game__release-header">
        <div class="flex flex-wrap items-center gap-2">
          <span class="review-game__version-pill">{{ release.versionName || t(`${PREVIEW}.game.unnamedRelease`) }}</span>
          <span v-if="release.releaseDate" class="review-game__release-date">{{ release.releaseDate }}</span>
        </div>
        <span class="review-game__release-count">
          {{ t(`${PREVIEW}.game.releaseResourceCount`, { packages: release.packages.length, links: release.links.length }) }}
        </span>
      </header>

      <p v-if="release.notes" class="review-game__notes">{{ release.notes }}</p>

      <ul v-if="release.packages.length || release.links.length" class="review-game__items">
        <li
          v-for="item in release.packages"
          :key="item.id || item.source.id"
          class="review-game__item"
          :data-testid="`review-game-package-${item.source.id}`"
        >
          <span class="review-game__item-icon"><UIcon name="i-lucide-file-archive" class="size-4" /></span>
          <div class="review-game__item-body">
            <div class="flex flex-wrap items-center gap-2">
              <strong>{{ packageTitle(item) }}</strong>
              <span
                :data-testid="`review-game-package-policy-${item.source.id}`"
                :class="[
                  'review-game__policy',
                  {
                    'review-game__policy--disabled': packagePolicy(item) === 'DISABLED',
                    'review-game__policy--gated': packagePolicy(item) !== 'ALLOW' && packagePolicy(item) !== 'DISABLED'
                  }
                ]"
              >
                <UIcon :name="policyIcon(packagePolicy(item))" class="size-3" />
                <span>{{ policyLabel(packagePolicy(item)) }}</span>
              </span>
            </div>
            <span class="review-game__item-meta">{{ packageMeta(item) }}</span>
          </div>
          <a
            v-if="item.source.url"
            class="review-game__download"
            :href="item.source.url"
            target="_blank"
            rel="noopener noreferrer"
          >
            <UIcon name="i-lucide-download" class="size-3.5" />
            <span>{{ t(`${PREVIEW}.game.download`) }}</span>
          </a>
          <span v-else class="review-chip review-chip--error">{{ t(`${PREVIEW}.unavailable`) }}</span>
        </li>

        <li
          v-for="link in release.links"
          :key="link.id || `${link.label}-${link.url}`"
          class="review-game__item review-game__item--link"
          :data-testid="`review-game-link-${link.position}`"
        >
          <span class="review-game__item-icon review-game__item-icon--link"><UIcon name="i-lucide-link" class="size-4" /></span>
          <div class="review-game__item-body">
            <div class="flex flex-wrap items-center gap-2">
              <strong>{{ link.label }}</strong>
              <span class="review-game__item-meta">{{ [link.host, platformName(link.platform)].filter(Boolean).join(' · ') }}</span>
              <span
                :data-testid="`review-game-link-policy-${link.position}`"
                :class="[
                  'review-game__policy',
                  {
                    'review-game__policy--disabled': linkPolicy(link) === 'DISABLED',
                    'review-game__policy--gated': linkPolicy(link) !== 'ALLOW' && linkPolicy(link) !== 'DISABLED'
                  }
                ]"
              >
                <UIcon :name="policyIcon(linkPolicy(link))" class="size-3" />
                <span>{{ policyLabel(linkPolicy(link)) }}</span>
              </span>
            </div>
            <a
              v-if="linkHref(link)"
              :href="linkHref(link)"
              target="_blank"
              rel="noopener noreferrer nofollow"
              referrerpolicy="no-referrer"
              class="review-game__url"
            >{{ link.url }}</a>
            <span v-else class="review-game__url">{{ link.url || '—' }}</span>
          </div>
          <span :class="['review-game__code', { 'review-game__code--muted': !link.extractionCode }]">
            {{ link.extractionCode ? t(`${PREVIEW}.game.extractionCode`, { code: link.extractionCode }) : t(`${PREVIEW}.game.noCode`) }}
          </span>
        </li>
      </ul>
      <p v-else class="review-game__notes">{{ t(`${PREVIEW}.game.noResources`) }}</p>
    </article>

    <!-- 附加下载文件（作者在下载设置中添加的独立补丁/文档/其他资源） -->
    <div v-if="standaloneDownloads.length" class="review-game__release" data-testid="review-game-extra-downloads">
      <header class="review-game__release-header">
        <span class="review-game__sub-title">{{ t(`${PREVIEW}.game.extraDownloads`) }}</span>
        <span class="review-game__release-count">{{ standaloneDownloads.length }}</span>
      </header>
      <ul class="review-game__items">
        <li v-for="extra in standaloneDownloads" :key="extra.assetId" class="review-game__item">
          <span class="review-game__item-icon"><UIcon name="i-lucide-paperclip" class="size-4" /></span>
          <div class="review-game__item-body">
            <div class="flex flex-wrap items-center gap-2">
              <strong>{{ extra.filename || `#${extra.assetId}` }}</strong>
              <span
                :class="[
                  'review-game__policy',
                  {
                    'review-game__policy--disabled': extra.policy === 'DISABLED',
                    'review-game__policy--gated': extra.policy !== 'ALLOW' && extra.policy !== 'DISABLED'
                  }
                ]"
              >
                <UIcon :name="policyIcon(extra.policy)" class="size-3" />
                <span>{{ policyLabel(extra.policy) }}</span>
              </span>
            </div>
            <span v-if="extra.byteSize" class="review-game__item-meta">{{ formatFileSize(extra.byteSize) }}</span>
          </div>
          <a
            class="review-game__download"
            :href="assetDownloadHref(extra.assetId)"
            target="_blank"
            rel="noopener noreferrer"
          >
            <UIcon name="i-lucide-download" class="size-3.5" />
            <span>{{ t(`${PREVIEW}.game.download`) }}</span>
          </a>
        </li>
      </ul>
    </div>

    <!-- 游戏展示媒体预览（若作品附带游戏截图或演示视频） -->
    <div v-if="showcaseMedia.length" class="review-game__showcase" data-testid="review-game-showcase">
      <span class="review-game__sub-title">{{ t(`${PREVIEW}.game.showcaseHeading`, { count: showcaseMedia.length }) }}</span>
      <div class="review-game__showcase-grid">
        <a
          v-for="item in showcaseMedia"
          :key="`${item.position}-${item.source.id}`"
          class="review-game__showcase-item"
          :href="item.source.url || undefined"
          target="_blank"
          rel="noopener noreferrer"
        >
          <img
            v-if="item.source.mimeType.startsWith('image/') && safeImageUrl(item.source.url)"
            loading="lazy"
            decoding="async"
            :src="safeImageUrl(item.source.url)"
            :alt="item.label"
          >
          <div v-else class="review-game__showcase-fallback">
            <UIcon :name="item.source.mimeType.startsWith('video/') ? 'i-lucide-film' : 'i-lucide-file'" class="size-5" />
            <span>{{ item.label || `#${item.source.id}` }}</span>
          </div>
        </a>
      </div>
    </div>
  </section>
</template>

<style scoped>
.review-game {
  display: grid;
  gap: 14px;
}

.review-game__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.review-game__heading {
  display: flex;
  align-items: center;
  gap: 10px;
}

.review-game__icon {
  display: inline-flex;
  width: 34px;
  height: 34px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.review-game__heading h3 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 700;
  color: var(--md-sys-color-on-surface);
}

.review-game__heading p {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--md-sys-color-on-surface-variant);
}

.review-game__sub-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--md-sys-color-on-surface);
}

.review-game__release {
  display: grid;
  gap: 12px;
  padding: 16px 18px;
  border-radius: var(--md-sys-shape-large, 16px);
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 65%, transparent);
  background: var(--md-sys-color-surface-container-low);
}

.review-game__release-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}

.review-game__version-pill {
  display: inline-flex;
  align-items: center;
  border-radius: 9999px;
  padding: 3px 10px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--md-sys-color-on-primary-container);
  background: var(--md-sys-color-primary-container);
}

.review-game__release-date,
.review-game__release-count {
  font-size: 12px;
  color: var(--md-sys-color-on-surface-variant);
  font-variant-numeric: tabular-nums;
}

.review-game__notes {
  margin: 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--md-sys-color-surface-container-lowest);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 12.5px;
  line-height: 1.55;
  white-space: pre-line;
}

.review-game__items {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.review-game__item {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent);
  background: var(--md-sys-color-surface-container-lowest);
}

.review-game__item--link {
  align-items: flex-start;
}

.review-game__item-icon {
  display: inline-flex;
  width: 34px;
  height: 34px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  color: var(--md-sys-color-primary);
  background: color-mix(in srgb, var(--md-sys-color-primary) 10%, transparent);
}

.review-game__item-icon--link {
  margin-top: 1px;
  color: var(--md-sys-color-tertiary);
  background: color-mix(in srgb, var(--md-sys-color-tertiary) 12%, transparent);
}

.review-game__item-body {
  display: grid;
  min-width: 0;
  flex: 1;
  gap: 3px;
}

.review-game__item-body strong {
  font-size: 13px;
  font-weight: 600;
  color: var(--md-sys-color-on-surface);
  overflow-wrap: anywhere;
}

.review-game__item-meta {
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11.5px;
}

.review-game__policy {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border-radius: 9999px;
  padding: 1px 8px;
  font-size: 11px;
  font-weight: 600;
  color: var(--md-sys-color-on-surface-variant);
  background: var(--md-sys-color-surface-container);
  white-space: nowrap;
}

.review-game__policy--gated {
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.review-game__policy--disabled {
  color: var(--md-sys-color-on-error-container);
  background: var(--md-sys-color-error-container);
}

.review-game__download {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 5px;
  border-radius: 9999px;
  padding: 5px 12px;
  font-size: 12px;
  font-weight: 600;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
  text-decoration: none;
  transition: filter 150ms ease;
}

.review-game__download:hover {
  filter: brightness(.96);
}

.review-game__url {
  display: inline-block;
  border-radius: 6px;
  padding: 2px 6px;
  margin-left: -6px;
  color: var(--md-sys-color-primary);
  font-size: 12px;
  line-height: 1.45;
  overflow-wrap: anywhere;
  text-decoration: none;
  transition: background-color 150ms ease;
}

.review-game__url:hover {
  background: color-mix(in srgb, var(--md-sys-color-primary) 10%, transparent);
}

.review-game__code {
  flex: none;
  border-radius: 8px;
  padding: 4px 10px;
  font-size: 11.5px;
  font-weight: 600;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  color: var(--md-sys-color-on-tertiary-container);
  background: var(--md-sys-color-tertiary-container);
  white-space: nowrap;
}

.review-game__code--muted {
  font-family: inherit;
  font-weight: 500;
  color: var(--md-sys-color-on-surface-variant);
  background: var(--md-sys-color-surface-container);
}

.review-game__showcase {
  display: grid;
  gap: 10px;
}

.review-game__showcase-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 10px;
}

.review-game__showcase-item {
  display: block;
  aspect-ratio: 16/9;
  overflow: hidden;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 60%, transparent);
  background: var(--md-sys-color-surface-container);
  text-decoration: none;
}

.review-game__showcase-item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.review-game__showcase-fallback {
  display: flex;
  width: 100%;
  height: 100%;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 8px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11px;
  text-align: center;
}

@media (max-width: 640px) {
  .review-game__item--link {
    flex-wrap: wrap;
  }
}
</style>
