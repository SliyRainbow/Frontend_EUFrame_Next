<script setup lang="ts">
/**
 * 审核员修订工作区 — 游戏实机展示媒体、发行版本、直传安装包与网盘链接结构化编辑器：
 * - 上半区管理 16:9 首屏轮播展示媒体（`PROMOTION` 截图或宣传视频），不再误入废弃的通用「文章附件」；
 * - 下半区按发行版本（v1.2.0...）聚合直传安装包与外部网盘链接，就地完成包体替换、网盘链接/提取码修正与逐项下载门槛设置。
 */
import { computed, inject, ref } from 'vue'
import { useI18n } from '#imports'
import ReviewEmptyState from '../ReviewEmptyState.vue'
import { useModeratorAssetUpload } from '../../../../composables/admin/useModeratorAssetUpload'
import { MODERATOR_MEDIA_PICKER_KEY } from '../../../../composables/admin/useModeratorMediaLibrary'
import { DOWNLOAD_POLICIES, isDownloadPolicy, type DownloadPolicy } from '../../../../features/content/model/downloadSettings'
import { GAME_ARCHITECTURES, GAME_PLATFORMS, type GameArchitecture, type GamePlatform } from '../../../../features/content/model/game'
import {
  createGameDownloadLink,
  createGamePackage,
  createGameRelease,
  createGameShowcaseMedia,
  type GameDownloadLinkDraft,
  type GamePackageDraft,
  type GameReleaseDraft,
  type GameShowcaseMediaDraft
} from '../../../../features/content/model/gameDraft'

const props = withDefaults(defineProps<{
  releases: GameReleaseDraft[]
  showcaseMedia: GameShowcaseMediaDraft[]
  policies: Record<string, DownloadPolicy>
  assetNames: Record<string, string>
  previewUrls: Record<string, string>
  disabled?: boolean
}>(), {
  disabled: false
})

const emit = defineEmits<{
  'update:releases': [releases: GameReleaseDraft[]]
  'update:showcaseMedia': [media: GameShowcaseMediaDraft[]]
  'update:policy': [assetId: string, policy: DownloadPolicy]
  'asset-uploaded': [asset: { assetId: string; filename: string; previewUrl?: string }]
}>()

const SECTION = 'admin.content.review.moderatorEditor.gameResources'
const { t } = useI18n()
const { fileInput, acceptAttribute, uploading, uploadMessage, pickAndUpload, onFileSelected } = useModeratorAssetUpload()
const mediaPicker = inject(MODERATOR_MEDIA_PICKER_KEY, null)
const brokenThumbs = ref<Record<string, boolean>>({})

const policyOptions = computed(() => DOWNLOAD_POLICIES.map(value => ({
  value,
  label: t(`download.settings.policies.${value}`)
})))

const platformOptions = computed(() => GAME_PLATFORMS.map(value => ({
  value,
  label: t(`game.detail.platforms.${value}`)
})))

const architectureOptions = computed(() => GAME_ARCHITECTURES.map(value => ({
  value,
  label: value === 'ANY' ? t('creator.game.architectures.ANY') : value
})))

const totalResourceCount = computed(() => props.releases.reduce(
  (sum, rel) => sum + rel.packages.length + rel.links.length,
  0
))

function policyOf(assetId: string): DownloadPolicy {
  return (assetId && props.policies[assetId]) || 'ALLOW'
}

function setPolicy(assetId: string, event: Event) {
  const next = valueFromEvent(event)
  if (assetId && isDownloadPolicy(next)) {
    emit('update:policy', assetId, next)
  }
}

function assetLabel(assetId: string): string {
  if (!assetId) return '—'
  return props.assetNames[assetId] || `#${assetId}`
}

function thumbUrl(assetId: string): string {
  if (!assetId || brokenThumbs.value[assetId]) return ''
  return props.previewUrls[assetId] || `/api/v1/media/${encodeURIComponent(assetId)}/content`
}

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function addShowcaseItem() {
  void pickAndUpload(['image', 'video'], (uploaded) => {
    emit('asset-uploaded', uploaded)
    const kind = uploaded.category === 'video' ? 'VIDEO' : 'IMAGE'
    emit('update:showcaseMedia', [
      ...props.showcaseMedia,
      createGameShowcaseMedia(uploaded.assetId, kind, '')
    ])
  })
}

function addShowcaseFromLibrary() {
  mediaPicker?.pickMultiple({
    kinds: ['IMAGE', 'VIDEO'],
    usedIds: props.showcaseMedia.map(item => item.assetId).filter(Boolean),
    title: t(`${SECTION}.showcaseHeading`),
    onSelectMany: (picked) => {
      const existing = new Set(props.showcaseMedia.map(item => item.assetId))
      const next = [...props.showcaseMedia]
      for (const item of picked) {
        emit('asset-uploaded', item)
        if (!existing.has(item.assetId)) {
          existing.add(item.assetId)
          next.push(createGameShowcaseMedia(item.assetId, item.kind === 'VIDEO' ? 'VIDEO' : 'IMAGE', ''))
        }
      }
      emit('update:showcaseMedia', next)
    }
  })
}

function updateShowcaseLabel(index: number, label: string) {
  emit('update:showcaseMedia', props.showcaseMedia.map((item, idx) => idx === index ? { ...item, label } : item))
}

function moveShowcase(index: number, delta: -1 | 1) {
  const target = index + delta
  if (target < 0 || target >= props.showcaseMedia.length) return
  const next = [...props.showcaseMedia]
  const cur = next[index]
  const other = next[target]
  if (!cur || !other) return
  next[index] = other
  next[target] = cur
  emit('update:showcaseMedia', next)
}

function removeShowcase(index: number) {
  emit('update:showcaseMedia', props.showcaseMedia.filter((_, idx) => idx !== index))
}

function updateRelease(index: number, patch: Partial<GameReleaseDraft>) {
  emit('update:releases', props.releases.map((rel, idx) => idx === index ? { ...rel, ...patch } : rel))
}

function addRelease() {
  emit('update:releases', [...props.releases, createGameRelease()])
}

function removeRelease(index: number) {
  const target = props.releases[index]
  if (!target || props.releases.length <= 1) return
  const targetCount = target.packages.length + target.links.length
  if (totalResourceCount.value - targetCount < 1) return
  emit('update:releases', props.releases.filter((_, idx) => idx !== index))
}

function addPackage(releaseIndex: number) {
  const rel = props.releases[releaseIndex]
  if (!rel) return
  void pickAndUpload(['archive'], (uploaded) => {
    emit('asset-uploaded', uploaded)
    const created = createGamePackage(uploaded.assetId)
    created.label = uploaded.filename.replace(/\.[^.]+$/, '').trim()
    updateRelease(releaseIndex, { packages: [...rel.packages, created] })
    emit('update:policy', uploaded.assetId, 'ALLOW')
  })
}

function addPackagesFromLibrary(releaseIndex: number) {
  const rel = props.releases[releaseIndex]
  if (!rel) return
  mediaPicker?.pickMultiple({
    kinds: ['ARCHIVE'],
    usedIds: rel.packages.map(pkg => pkg.assetId).filter(Boolean),
    title: t(`${SECTION}.packagesHeading`),
    onSelectMany: (picked) => {
      const latest = props.releases[releaseIndex]
      if (!latest) return
      const nextPackages = [...latest.packages]
      for (const item of picked) {
        emit('asset-uploaded', item)
        const created = createGamePackage(item.assetId)
        created.label = item.filename.replace(/\.[^.]+$/, '').trim()
        nextPackages.push(created)
        emit('update:policy', item.assetId, 'ALLOW')
      }
      updateRelease(releaseIndex, { packages: nextPackages })
    }
  })
}

function replacePackage(releaseIndex: number, pkgIndex: number) {
  const rel = props.releases[releaseIndex]
  const pkg = rel?.packages[pkgIndex]
  if (!rel || !pkg) return
  const prevPolicy = policyOf(pkg.assetId)
  void pickAndUpload(['archive'], (uploaded) => {
    emit('asset-uploaded', uploaded)
    patchPackage(releaseIndex, pkgIndex, { assetId: uploaded.assetId })
    emit('update:policy', uploaded.assetId, prevPolicy)
  })
}

function replacePackageFromLibrary(releaseIndex: number, pkgIndex: number) {
  const rel = props.releases[releaseIndex]
  const pkg = rel?.packages[pkgIndex]
  if (!rel || !pkg) return
  const prevPolicy = policyOf(pkg.assetId)
  mediaPicker?.pickSingle({
    kinds: ['ARCHIVE'],
    usedIds: rel.packages.filter((_, idx) => idx !== pkgIndex).map(p => p.assetId).filter(Boolean),
    title: t(`${SECTION}.replacePackage`),
    onSelect: (picked) => {
      emit('asset-uploaded', picked)
      patchPackage(releaseIndex, pkgIndex, { assetId: picked.assetId })
      emit('update:policy', picked.assetId, prevPolicy)
    }
  })
}

function patchPackage(releaseIndex: number, pkgIndex: number, patch: Partial<GamePackageDraft>) {
  const rel = props.releases[releaseIndex]
  if (!rel) return
  updateRelease(releaseIndex, {
    packages: rel.packages.map((pkg, idx) => idx === pkgIndex ? { ...pkg, ...patch } : pkg)
  })
}

function removePackage(releaseIndex: number, pkgIndex: number) {
  if (totalResourceCount.value <= 1) return
  const rel = props.releases[releaseIndex]
  if (!rel) return
  updateRelease(releaseIndex, {
    packages: rel.packages.filter((_, idx) => idx !== pkgIndex)
  })
}

function addLink(releaseIndex: number) {
  const rel = props.releases[releaseIndex]
  if (!rel) return
  const created = createGameDownloadLink()
  created.downloadPolicy = 'ALLOW'
  updateRelease(releaseIndex, { links: [...rel.links, created] })
}

function patchLink(releaseIndex: number, linkIndex: number, patch: Partial<GameDownloadLinkDraft>) {
  const rel = props.releases[releaseIndex]
  if (!rel) return
  updateRelease(releaseIndex, {
    links: rel.links.map((link, idx) => idx === linkIndex ? { ...link, ...patch } : link)
  })
}

function removeLink(releaseIndex: number, linkIndex: number) {
  if (totalResourceCount.value <= 1) return
  const rel = props.releases[releaseIndex]
  if (!rel) return
  updateRelease(releaseIndex, {
    links: rel.links.filter((_, idx) => idx !== linkIndex)
  })
}
</script>

<!-- Material Web components use native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div class="game-editor-stack" data-testid="review-editor-game-resources">
    <input ref="fileInput" class="sr-only" type="file" :accept="acceptAttribute" @change="onFileSelected">

    <!-- 1. 实机展示媒体（轮播截图与宣传视频） -->
    <section class="editor-card">
      <header class="editor-card__header">
        <div class="flex min-w-0 flex-[1_1_16rem] items-center gap-2.5">
          <span class="editor-card__badge"><UIcon name="i-lucide-monitor-play" class="size-4" /></span>
          <div class="flex min-w-0 flex-1 items-center gap-2">
            <h3>{{ t(`${SECTION}.showcaseHeading`) }}</h3>
            <span v-if="showcaseMedia.length" class="count-pill">{{ showcaseMedia.length }}</span>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <md-filled-tonal-button
            v-if="mediaPicker"
            data-testid="review-game-add-showcase-library"
            :disabled="disabled || uploading || undefined"
            @click="addShowcaseFromLibrary"
          >
            <UIcon slot="icon" name="i-lucide-library" class="size-4" />
            {{ t('admin.content.review.moderatorEditor.mediaLibrary.pickAction') }}
          </md-filled-tonal-button>
          <md-outlined-button
            data-testid="review-game-add-showcase"
            :disabled="disabled || uploading || undefined"
            @click="addShowcaseItem"
          >
            <UIcon slot="icon" name="i-lucide-upload" class="size-4" />
            {{ t(`${SECTION}.addShowcase`) }}
          </md-outlined-button>
        </div>
      </header>

      <div v-if="showcaseMedia.length" class="showcase-grid">
        <article v-for="(item, idx) in showcaseMedia" :key="item.key" class="showcase-item">
          <div class="showcase-item__thumb">
            <img
              v-if="item.kind === 'IMAGE' && thumbUrl(item.assetId)"
              loading="lazy"
              decoding="async"
              :src="thumbUrl(item.assetId)"
              alt=""
              @error="brokenThumbs[item.assetId] = true"
            >
            <UIcon v-else :name="item.kind === 'VIDEO' ? 'i-lucide-film' : 'i-lucide-image'" class="size-5 text-[var(--md-sys-color-primary)]" />
          </div>
          <md-outlined-text-field
            class="min-w-0 flex-1"
            :label="t(`${SECTION}.showcaseLabel`)"
            :maxlength="100"
            :value="item.label"
            :disabled="disabled || undefined"
            @input="updateShowcaseLabel(idx, valueFromEvent($event))"
          />
          <div class="flex items-center gap-0.5">
            <md-icon-button type="button" :disabled="disabled || idx === 0 || undefined" :aria-label="t('common.moveUp')" @click="moveShowcase(idx, -1)">
              <UIcon name="i-lucide-arrow-up" class="size-4" />
            </md-icon-button>
            <md-icon-button type="button" :disabled="disabled || idx === showcaseMedia.length - 1 || undefined" :aria-label="t('common.moveDown')" @click="moveShowcase(idx, 1)">
              <UIcon name="i-lucide-arrow-down" class="size-4" />
            </md-icon-button>
            <md-icon-button type="button" :disabled="disabled || undefined" :aria-label="t('common.delete')" @click="removeShowcase(idx)">
              <UIcon name="i-lucide-trash-2" class="size-4" />
            </md-icon-button>
          </div>
        </article>
      </div>
      <ReviewEmptyState v-else icon="i-lucide-images" :message="t(`${SECTION}.showcaseEmpty`)" />
    </section>

    <!-- 2. 发行版本、安装包与网盘链接 -->
    <section class="editor-card">
      <header class="editor-card__header">
        <div class="flex min-w-0 flex-[1_1_16rem] items-center gap-2.5">
          <span class="editor-card__badge"><UIcon name="i-lucide-layers" class="size-4" /></span>
          <div class="flex min-w-0 flex-1 items-center gap-2">
            <h3>{{ t(`${SECTION}.releasesHeading`) }}</h3>
            <span class="count-pill">{{ releases.length }}</span>
          </div>
        </div>
        <md-outlined-button
          data-testid="review-game-add-release"
          :disabled="disabled || undefined"
          @click="addRelease"
        >
          <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
          {{ t(`${SECTION}.addRelease`) }}
        </md-outlined-button>
      </header>

      <div class="release-stack">
        <article
          v-for="(rel, relIdx) in releases"
          :key="rel.key"
          class="release-unit"
          :data-testid="`review-game-release-${relIdx}`"
        >
          <div class="release-unit__meta">
            <md-outlined-text-field
              :label="t(`${SECTION}.versionName`)"
              :maxlength="64"
              :value="rel.versionName"
              :disabled="disabled || undefined"
              @input="updateRelease(relIdx, { versionName: valueFromEvent($event) })"
            />
            <md-outlined-text-field
              :label="t(`${SECTION}.releaseDate`)"
              placeholder="YYYY-MM-DD"
              :value="rel.releaseDate"
              :disabled="disabled || undefined"
              @input="updateRelease(relIdx, { releaseDate: valueFromEvent($event) })"
            />
            <md-icon-button
              v-if="releases.length > 1"
              type="button"
              :disabled="disabled || totalResourceCount - (rel.packages.length + rel.links.length) < 1 || undefined"
              :aria-label="t('common.delete')"
              @click="removeRelease(relIdx)"
            >
              <UIcon name="i-lucide-trash-2" class="size-4" />
            </md-icon-button>
          </div>

          <md-outlined-text-field
            type="textarea"
            :rows="2"
            :label="t(`${SECTION}.releaseNotes`)"
            :maxlength="2000"
            :value="rel.notes"
            :disabled="disabled || undefined"
            @input="updateRelease(relIdx, { notes: valueFromEvent($event) })"
          />

          <!-- 站内直传安装包 -->
          <div class="sub-panel" :class="{ 'sub-panel--collapsed': !rel.packages.length }">
            <div class="sub-panel__head">
              <div class="flex min-w-0 flex-wrap items-center gap-2">
                <UIcon name="i-lucide-package" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
                <strong>{{ t(`${SECTION}.packagesHeading`) }}</strong>
                <span v-if="rel.packages.length" class="sub-count-pill">{{ rel.packages.length }}</span>
                <span v-else class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${SECTION}.packagesEmpty`) }}</span>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <md-text-button
                  v-if="mediaPicker"
                  class="compact-btn"
                  :data-testid="`review-game-add-pkg-library-${relIdx}`"
                  :disabled="disabled || uploading || undefined"
                  @click="addPackagesFromLibrary(relIdx)"
                >
                  <UIcon slot="icon" name="i-lucide-library" class="size-3.5" />
                  {{ t('admin.content.review.moderatorEditor.mediaLibrary.pickShort') }}
                </md-text-button>
                <md-filled-tonal-button class="compact-btn" :disabled="disabled || uploading || undefined" @click="addPackage(relIdx)">
                  <UIcon slot="icon" name="i-lucide-upload" class="size-3.5" />
                  {{ t(`${SECTION}.addPackage`) }}
                </md-filled-tonal-button>
              </div>
            </div>
            <div v-if="rel.packages.length" class="sub-list">
              <div v-for="(pkg, pkgIdx) in rel.packages" :key="pkg.key" class="pkg-row">
                <div class="pkg-row__file">
                  <UIcon name="i-lucide-package" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
                  <strong class="min-w-0 flex-1 truncate text-xs font-semibold">{{ assetLabel(pkg.assetId) }}</strong>
                  <md-text-button
                    v-if="mediaPicker"
                    class="compact-btn"
                    :data-testid="`review-game-pkg-library-${relIdx}-${pkgIdx}`"
                    :disabled="disabled || uploading || undefined"
                    @click="replacePackageFromLibrary(relIdx, pkgIdx)"
                  >
                    {{ t('admin.content.review.moderatorEditor.mediaLibrary.pickShort') }}
                  </md-text-button>
                  <md-text-button class="compact-btn" :disabled="disabled || uploading || undefined" @click="replacePackage(relIdx, pkgIdx)">
                    {{ t(`${SECTION}.replacePackage`) }}
                  </md-text-button>
                  <md-icon-button
                    type="button"
                    :disabled="disabled || totalResourceCount <= 1 || undefined"
                    :title="totalResourceCount <= 1 ? t(`${SECTION}.minOneResource`) : undefined"
                    :aria-label="t('common.delete')"
                    @click="removePackage(relIdx, pkgIdx)"
                  >
                    <UIcon name="i-lucide-trash-2" class="size-4" />
                  </md-icon-button>
                </div>
                <div class="pkg-row__fields">
                  <md-outlined-text-field
                    :label="t(`${SECTION}.packageLabel`)"
                    :maxlength="100"
                    :value="pkg.label"
                    :disabled="disabled || undefined"
                    @input="patchPackage(relIdx, pkgIdx, { label: valueFromEvent($event) })"
                  />
                  <md-outlined-select
                    menu-positioning="fixed"
                    :label="t(`${SECTION}.platform`)"
                    :value="pkg.platform"
                    :disabled="disabled || undefined"
                    @change="patchPackage(relIdx, pkgIdx, { platform: valueFromEvent($event) as GamePlatform })"
                  >
                    <md-select-option v-for="plat in platformOptions" :key="plat.value" :value="plat.value" :display-text="plat.label">
                      <div slot="headline">{{ plat.label }}</div>
                    </md-select-option>
                  </md-outlined-select>
                  <md-outlined-select
                    menu-positioning="fixed"
                    :label="t(`${SECTION}.architecture`)"
                    :value="pkg.architecture"
                    :disabled="disabled || undefined"
                    @change="patchPackage(relIdx, pkgIdx, { architecture: valueFromEvent($event) as GameArchitecture })"
                  >
                    <md-select-option v-for="arch in architectureOptions" :key="arch.value" :value="arch.value" :display-text="arch.label">
                      <div slot="headline">{{ arch.label }}</div>
                    </md-select-option>
                  </md-outlined-select>
                  <md-outlined-select
                    menu-positioning="fixed"
                    :data-testid="pkg.assetId ? `review-download-asset-${pkg.assetId}` : undefined"
                    :label="t('download.settings.permission')"
                    :value="policyOf(pkg.assetId)"
                    :disabled="disabled || undefined"
                    @change="setPolicy(pkg.assetId, $event)"
                  >
                    <md-select-option v-for="opt in policyOptions" :key="opt.value" :value="opt.value" :display-text="opt.label">
                      <div slot="headline">{{ opt.label }}</div>
                    </md-select-option>
                  </md-outlined-select>
                </div>
              </div>
            </div>
          </div>

          <!-- 外部网盘链接 -->
          <div class="sub-panel" :class="{ 'sub-panel--collapsed': !rel.links.length }">
            <div class="sub-panel__head">
              <div class="flex min-w-0 flex-wrap items-center gap-2">
                <UIcon name="i-lucide-cloud-download" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
                <strong>{{ t(`${SECTION}.linksHeading`) }}</strong>
                <span v-if="rel.links.length" class="sub-count-pill">{{ rel.links.length }}</span>
                <span v-else class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${SECTION}.linksEmpty`) }}</span>
              </div>
              <md-filled-tonal-button class="compact-btn" :disabled="disabled || undefined" @click="addLink(relIdx)">
                <UIcon slot="icon" name="i-lucide-plus" class="size-3.5" />
                {{ t(`${SECTION}.addLink`) }}
              </md-filled-tonal-button>
            </div>
            <div v-if="rel.links.length" class="sub-list">
              <div v-for="(link, linkIdx) in rel.links" :key="link.key" class="pkg-row">
                <div class="link-row__top">
                  <md-outlined-text-field
                    :label="t(`${SECTION}.linkLabel`)"
                    required
                    :maxlength="100"
                    :value="link.label"
                    :disabled="disabled || undefined"
                    @input="patchLink(relIdx, linkIdx, { label: valueFromEvent($event) })"
                  />
                  <md-outlined-text-field
                    :label="t(`${SECTION}.linkUrl`)"
                    required
                    :maxlength="2048"
                    :value="link.url"
                    :disabled="disabled || undefined"
                    @input="patchLink(relIdx, linkIdx, { url: valueFromEvent($event) })"
                  />
                  <md-icon-button
                    type="button"
                    :disabled="disabled || totalResourceCount <= 1 || undefined"
                    :aria-label="t('common.delete')"
                    @click="removeLink(relIdx, linkIdx)"
                  >
                    <UIcon name="i-lucide-trash-2" class="size-4" />
                  </md-icon-button>
                </div>
                <div class="link-row__meta">
                  <md-outlined-text-field
                    :label="t(`${SECTION}.extractionCode`)"
                    :maxlength="32"
                    :value="link.extractionCode"
                    :disabled="disabled || undefined"
                    @input="patchLink(relIdx, linkIdx, { extractionCode: valueFromEvent($event) })"
                  />
                  <md-outlined-select
                    menu-positioning="fixed"
                    :label="t(`${SECTION}.platform`)"
                    :value="link.platform"
                    :disabled="disabled || undefined"
                    @change="patchLink(relIdx, linkIdx, { platform: valueFromEvent($event) as GamePlatform })"
                  >
                    <md-select-option v-for="plat in platformOptions" :key="plat.value" :value="plat.value" :display-text="plat.label">
                      <div slot="headline">{{ plat.label }}</div>
                    </md-select-option>
                  </md-outlined-select>
                  <md-outlined-select
                    menu-positioning="fixed"
                    :data-testid="`review-download-link-${link.linkId || linkIdx}`"
                    :label="t('download.settings.permission')"
                    :value="link.downloadPolicy || 'ALLOW'"
                    :disabled="disabled || undefined"
                    @change="patchLink(relIdx, linkIdx, { downloadPolicy: valueFromEvent($event) as DownloadPolicy })"
                  >
                    <md-select-option v-for="opt in policyOptions" :key="opt.value" :value="opt.value" :display-text="opt.label">
                      <div slot="headline">{{ opt.label }}</div>
                    </md-select-option>
                  </md-outlined-select>
                </div>
              </div>
            </div>
          </div>
        </article>
      </div>

      <p v-if="uploadMessage" class="upload-status" aria-live="polite">{{ uploadMessage }}</p>
    </section>
  </div>
</template>

<style scoped>
.game-editor-stack {
  display: grid;
  gap: 16px;
}

.editor-card {
  display: grid;
  gap: 16px;
  padding: 20px 22px;
  border-radius: var(--md-sys-shape-extra-large, 24px);
  background: var(--md-sys-color-surface-container-low);
}

.editor-card__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.editor-card__badge {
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

.editor-card__header h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
}

.count-pill,
.sub-count-pill {
  display: inline-flex;
  min-width: 22px;
  height: 20px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  padding-inline: 7px;
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.sub-count-pill {
  min-width: 19px;
  height: 17px;
  padding-inline: 5px;
  font-size: 10.5px;
}

.showcase-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 420px), 1fr));
  gap: 10px;
}

.showcase-item {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 14px;
  background: var(--md-sys-color-surface-container);
}

.game-editor-stack md-outlined-text-field,
.game-editor-stack md-outlined-select {
  width: 100%;
  min-width: 0;
}

.showcase-item__thumb {
  display: grid;
  width: 64px;
  height: 38px;
  flex: none;
  place-items: center;
  overflow: hidden;
  border-radius: 8px;
  background: var(--md-sys-color-surface-container-high);
}

.showcase-item__thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.release-stack {
  display: grid;
  gap: 14px;
}

.release-unit {
  display: grid;
  gap: 12px;
  padding: 16px;
  border-radius: 18px;
  background: var(--md-sys-color-surface-container);
}

.release-unit__meta {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
}

.sub-panel {
  display: grid;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--md-sys-color-surface-container-low);
}

.sub-panel--collapsed {
  padding-block: 8px;
}

.sub-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sub-panel__head strong {
  font-size: 13px;
  font-weight: 700;
}

.sub-list {
  display: grid;
  gap: 10px;
}

.pkg-row {
  display: grid;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--md-sys-color-surface-container);
}

.pkg-row__file {
  display: flex;
  align-items: center;
  gap: 8px;
}

.pkg-row__fields {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.link-row__top {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) auto;
  align-items: start;
  gap: 8px;
}

.link-row__meta {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1fr) minmax(0, 1.15fr);
  gap: 8px;
}

.compact-btn {
  --md-filled-tonal-button-container-height: 32px;
  --md-filled-tonal-button-leading-space: 12px;
  --md-filled-tonal-button-trailing-space: 12px;
  --md-filled-tonal-button-label-text-size: 12px;
  --md-text-button-container-height: 32px;
  --md-text-button-leading-space: 10px;
  --md-text-button-trailing-space: 10px;
  --md-text-button-label-text-size: 12px;
}

.upload-status {
  margin: 0;
  padding: 10px 14px;
  border-radius: 12px;
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-size: 12px;
  font-weight: 500;
}

@media (max-width: 900px) {
  .release-unit__meta,
  .pkg-row__fields,
  .link-row__top,
  .link-row__meta {
    grid-template-columns: 1fr;
  }
}
</style>
