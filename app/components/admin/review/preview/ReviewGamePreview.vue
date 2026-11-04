<script setup lang="ts">
/**
 * 审核台的游戏预览：按版本列出站内文件与网盘链接。审核员直接拿到文件、看到网盘完整地址与提取码，
 * 好核实资源可用、与投稿一致——读者那边的限流领取流程在这里不需要。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { ArticleTypedContent, GameDownloadLink, GamePackage } from '../../../../features/content/model/content-article'
import { inferGameArchitecture, inferGamePlatform, linkHost, readablePackageName } from '../../../../features/content/model/game'
import { formatFileSize } from '../../../../utils/file-size'

const props = defineProps<{ content: Extract<ArticleTypedContent, { kind: 'GAME' }> }>()

const PREVIEW = 'admin.content.review.preview'
const { t } = useI18n()

const details = computed(() => [
  { key: 'developer', value: props.content.developer },
  { key: 'engine', value: props.content.engine },
  { key: 'releaseDate', value: props.content.releaseDate ?? '' }
].filter(item => item.value))

function platformName(platform: string): string {
  return t(`game.detail.platforms.${platform}`)
}

/** 与作品页同一口径：作者没选平台、架构的老资源按文件名推断，审核员看到的就是读者看到的 */
function packagePlatform(item: GamePackage): string {
  return item.platform !== 'OTHER' ? item.platform : inferGamePlatform(item.fileName)
}

function packageTitle(item: GamePackage): string {
  return item.label || readablePackageName(item.fileName) || platformName(packagePlatform(item))
}

function packageMeta(item: GamePackage): string {
  const architecture = item.architecture !== 'ANY' ? item.architecture : inferGameArchitecture(item.fileName)
  return [
    platformName(packagePlatform(item)),
    architecture !== 'ANY' ? architecture.toLowerCase() : '',
    item.source.byteSize ? formatFileSize(item.source.byteSize) : '',
    item.label && item.fileName ? readablePackageName(item.fileName) : ''
  ].filter(Boolean).join(' · ')
}

/** 后端已校验过域名；这里再确认一次是 https，才绑定到 href */
function linkHref(link: GameDownloadLink): string {
  return link.url && linkHost(link.url) ? link.url : ''
}
</script>

<template>
  <section data-testid="review-game-preview" class="review-game">
    <dl v-if="details.length" class="review-game__details">
      <div v-for="item in details" :key="item.key"><dt>{{ t(`${PREVIEW}.game.${item.key}`) }}</dt><dd>{{ item.value }}</dd></div>
    </dl>
    <div v-if="!content.releases.length" class="review-unavailable">
      <UIcon name="i-lucide-package-x" /><span>{{ t(`${PREVIEW}.game.empty`) }}</span>
    </div>
    <article v-for="(release, index) in content.releases" :key="release.id || `new-${index}`" class="review-game__release">
      <header>
        <h4>{{ release.versionName || t(`${PREVIEW}.game.unnamedRelease`) }}</h4>
        <span v-if="release.releaseDate">{{ release.releaseDate }}</span>
      </header>
      <p v-if="release.notes" class="review-game__notes">{{ release.notes }}</p>
      <ul class="review-game__items">
        <li v-for="item in release.packages" :key="item.id || item.source.id" :data-testid="`review-game-package-${item.source.id}`">
          <UIcon name="i-lucide-file-archive" />
          <div>
            <strong>{{ packageTitle(item) }}</strong>
            <span>{{ packageMeta(item) }}</span>
          </div>
          <a v-if="item.source.url" :href="item.source.url" target="_blank" rel="noopener noreferrer">{{ t(`${PREVIEW}.game.download`) }}</a>
          <span v-else class="review-chip review-chip--error">{{ t(`${PREVIEW}.unavailable`) }}</span>
        </li>
        <li v-for="link in release.links" :key="link.id || `${link.label}-${link.url}`" :data-testid="`review-game-link-${link.position}`">
          <UIcon name="i-lucide-link" />
          <div>
            <strong>{{ link.label }}</strong>
            <span>{{ [link.host, platformName(link.platform)].filter(Boolean).join(' · ') }}</span>
            <a v-if="linkHref(link)" :href="linkHref(link)" target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer" class="review-game__url">{{ link.url }}</a>
            <span v-else class="review-game__url">{{ link.url || '—' }}</span>
            <span>{{ link.extractionCode ? t(`${PREVIEW}.game.extractionCode`, { code: link.extractionCode }) : t(`${PREVIEW}.game.noCode`) }}</span>
          </div>
        </li>
      </ul>
      <p v-if="!release.packages.length && !release.links.length" class="review-game__notes">{{ t(`${PREVIEW}.game.noResources`) }}</p>
    </article>
  </section>
</template>

<style scoped>
.review-game { display:grid; gap:14px; }
.review-game__details { display:flex; flex-wrap:wrap; gap:8px 24px; font-size:13px; }
.review-game__details dt { color:var(--md-sys-color-on-surface-variant); font-size:12px; }
.review-game__details dd { margin:2px 0 0; font-weight:600; }
.review-game__release { display:grid; gap:10px; padding:14px 16px; border-radius:var(--md-sys-shape-medium,12px); background:var(--md-sys-color-surface-container-low); }
.review-game__release header { display:flex; align-items:baseline; justify-content:space-between; gap:12px; }
.review-game__release h4 { font-size:14px; font-weight:600; }
.review-game__release header span,.review-game__notes { color:var(--md-sys-color-on-surface-variant); font-size:12px; white-space:pre-line; }
.review-game__items { display:grid; gap:8px; }
.review-game__items li { display:flex; min-width:0; align-items:flex-start; gap:10px; }
.review-game__items li > svg { width:18px; height:18px; flex:none; margin-top:2px; color:var(--md-sys-color-primary); }
.review-game__items li > div { display:grid; min-width:0; flex:1; gap:2px; }
.review-game__items strong { font-size:13px; }
.review-game__items span { color:var(--md-sys-color-on-surface-variant); font-size:12px; }
.review-game__items li > a,.review-game__url { color:var(--md-sys-color-primary); font-size:12px; overflow-wrap:anywhere; }
</style>
