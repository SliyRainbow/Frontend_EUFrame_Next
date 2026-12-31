<script setup lang="ts">
/**
 * 游戏的一个版本：版本号、发行日期、更新说明，以及这个版本下的资源文件与网盘链接。
 *
 * 选好资源文件后按文件名预填平台与架构（作者没改过默认值时），粘贴网盘链接后按域名预填名称（名称还空着时）；
 * 站内安装包与网盘链接均在此卡片内就地配置下载条件，保持交互与视觉对称一致。
 */
import {
  DOWNLOAD_POLICIES,
  isDownloadPolicy,
  resolveAssetDownloadPolicy,
  type ContentDownloadSettings,
  type DownloadPolicy
} from '../../../features/content/model/downloadSettings'
import { computed } from 'vue'
import { useI18n } from '#imports'
import MediaAssetField from './MediaAssetField.vue'
import UMdSelect from '../../ui/UMdSelect.vue'
import {
  createGameDownloadLink,
  createGamePackage,
  type ContentDraftValidationIssue,
  type GameDownloadLinkDraft,
  type GamePackageDraft,
  type GameReleaseDraft
} from '../../../features/content/model/draft'
import {
  GAME_ARCHITECTURES,
  GAME_LIMITS,
  GAME_PLATFORMS,
  inferGameArchitecture,
  inferGamePlatform,
  knownLinkHostName,
  linkHost,
  type GameArchitecture,
  type GamePlatform
} from '../../../features/content/model/game'

const props = defineProps<{
  release: GameReleaseDraft
  index: number
  count: number
  issues: ContentDraftValidationIssue[]
  downloadSettings?: ContentDownloadSettings
}>()

const emit = defineEmits<{
  'update:release': [release: GameReleaseDraft]
  'update:downloadPolicy': [assetId: string, policy: DownloadPolicy]
  'move': [direction: -1 | 1]
  'remove': []
}>()

const { t } = useI18n()
const path = computed(() => `game.releases.${props.index}`)
const downloadOptions = computed(() => DOWNLOAD_POLICIES.map(value => ({ value, label: t(`download.settings.policies.${value}`) })))
const platformOptions = computed(() => GAME_PLATFORMS.map(value => ({ value, label: t(`creator.game.platforms.${value}`) })))
const architectureOptions = computed(() => GAME_ARCHITECTURES.map(value => ({ value, label: t(`creator.game.architectures.${value}`) })))
const title = computed(() => props.release.versionName.trim() || t('creator.game.unnamedRelease'))

function policyOf(assetId: string | undefined): DownloadPolicy {
  return resolveAssetDownloadPolicy(props.downloadSettings, assetId)
}

function setPackagePolicy(assetId: string | undefined, next: string) {
  if (assetId && isDownloadPolicy(next)) {
    emit('update:downloadPolicy', assetId, next)
  }
}

function update(patch: Partial<GameReleaseDraft>) {
  emit('update:release', { ...props.release, ...patch })
}

function moved<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction
  if (target < 0 || target >= items.length) return items
  const next = [...items]
  const [item] = next.splice(index, 1)
  if (item !== undefined) next.splice(target, 0, item)
  return next
}

function updatePackage(index: number, patch: Partial<GamePackageDraft>) {
  update({ packages: props.release.packages.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) })
}

/**
 * 选好文件后，作者还没动过平台与架构时按文件名预填。
 * 文件框紧接着 update:modelValue 发出这个事件，那时 props 还是旧的（文件 id 仍为空），
 * 所以文件 id 要和推断结果放在同一次更新里，否则会把刚选的文件冲掉。
 */
function packagePicked(index: number, asset: { id: string, originalFilename: string }) {
  const item = props.release.packages[index]
  if (!item) return
  const patch: Partial<GamePackageDraft> = { assetId: asset.id }
  if (item.platform === 'OTHER') patch.platform = inferGamePlatform(asset.originalFilename)
  if (item.architecture === 'ANY') patch.architecture = inferGameArchitecture(asset.originalFilename)
  updatePackage(index, patch)
}

function updateLink(index: number, patch: Partial<GameDownloadLinkDraft>) {
  update({ links: props.release.links.map((link, linkIndex) => linkIndex === index ? { ...link, ...patch } : link) })
}

/** 粘贴地址后名称还空着，就按域名预填「百度网盘」这类名称 */
function linkUrlChanged(index: number, url: string) {
  const link = props.release.links[index]
  if (!link) return
  const host = linkHost(url)
  const label = !link.label.trim() && host ? knownLinkHostName(host) : ''
  updateLink(index, label ? { url, label } : { url })
}

/** 需要更具体说法的字段问题；其余沿用通用校验文案 */
const FIELD_MESSAGES: Record<string, Partial<Record<ContentDraftValidationIssue['code'], string>>> = {
  versionName: { duplicate: 'creator.game.fieldIssues.duplicateVersion' },
  assetId: { required: 'creator.game.fieldIssues.fileRequired', duplicate: 'creator.game.fieldIssues.duplicateFile' },
  url: { invalid: 'creator.game.fieldIssues.invalidUrl', host_not_allowed: 'creator.game.fieldIssues.hostNotAllowed' },
  extractionCode: { invalid: 'creator.game.fieldIssues.invalidCode' }
}

function issueText(field: string): string {
  const issue = props.issues.find(item => item.path === `${path.value}.${field}`)
  if (!issue) return ''
  const name = field.split('.').pop() ?? field
  return t(FIELD_MESSAGES[name]?.[issue.code] ?? `creator.validation.${issue.code}`)
}

function value(event: Event): string {
  return (event.target as HTMLInputElement | HTMLTextAreaElement).value
}
</script>

<template>
  <article :data-testid="`game-release-${index}`" class="min-w-0 space-y-5 rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:p-5">
    <header class="flex min-h-10 items-center justify-between gap-3">
      <h3 class="flex min-w-0 items-center gap-2 text-sm font-semibold">
        <span class="shrink-0 rounded-full bg-[var(--md-sys-color-secondary-container)] px-2.5 py-0.5 text-xs text-[var(--md-sys-color-on-secondary-container)] tabular-nums">{{ t('creator.game.releaseNumber', { number: index + 1 }) }}</span>
        <span class="truncate" :class="{ 'text-[var(--md-sys-color-on-surface-variant)]': !release.versionName.trim() }">{{ title }}</span>
      </h3>
      <div class="flex shrink-0 items-center gap-1">
        <button type="button" class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :disabled="index === 0" :title="t('creator.game.moveReleaseUp')" :aria-label="t('creator.game.moveReleaseUp')" @click="emit('move', -1)">
          <UIcon name="i-lucide-arrow-up" class="size-4" />
        </button>
        <button type="button" class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :disabled="index === count - 1" :title="t('creator.game.moveReleaseDown')" :aria-label="t('creator.game.moveReleaseDown')" @click="emit('move', 1)">
          <UIcon name="i-lucide-arrow-down" class="size-4" />
        </button>
        <button :data-testid="`game-release-remove-${index}`" type="button" class="grid size-9 place-items-center rounded-full text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]" :title="t('creator.game.removeRelease')" :aria-label="t('creator.game.removeRelease')" @click="emit('remove')">
          <UIcon name="i-lucide-trash-2" class="size-4" />
        </button>
      </div>
    </header>

    <div class="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
      <label class="block space-y-1.5">
        <span class="block text-sm font-medium leading-5">{{ t('creator.game.versionName') }}</span>
        <input :data-testid="`game-release-version-${index}`" :value="release.versionName" maxlength="64" :placeholder="t('creator.game.versionPlaceholder')" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" :aria-invalid="Boolean(issueText('versionName'))" @input="update({ versionName: value($event) })">
        <span v-if="issueText('versionName')" role="alert" class="block text-xs text-[var(--md-sys-color-error)]">{{ issueText('versionName') }}</span>
      </label>
      <label class="block space-y-1.5">
        <span class="block text-sm font-medium leading-5">{{ t('creator.game.releaseDateLabel') }}</span>
        <input :value="release.releaseDate" type="date" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="update({ releaseDate: value($event) })">
      </label>
      <label class="block space-y-1.5 md:col-span-2">
        <span class="block text-sm font-medium leading-5">{{ t('creator.game.notes') }}</span>
        <textarea :value="release.notes" maxlength="2000" rows="2" :placeholder="t('creator.game.notesPlaceholder')" class="w-full resize-y rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="update({ notes: value($event) })" />
      </label>
    </div>

    <section class="space-y-3" :aria-label="t('creator.game.packagesSection')">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 class="text-sm font-semibold">
            {{ t('creator.game.packagesSection') }}
          </h4>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('creator.game.packagesHint') }}
          </p>
        </div>
        <button :data-testid="`game-add-package-${index}`" type="button" class="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :disabled="release.packages.length >= GAME_LIMITS.packagesPerRelease" @click="update({ packages: [...release.packages, createGamePackage()] })">
          <UIcon name="i-lucide-file-plus" class="size-4" />
          {{ t('creator.game.addPackage') }}
        </button>
      </div>
      <div v-for="(item, packageIndex) in release.packages" :key="item.key" :data-testid="`game-package-${index}-${packageIndex}`" class="grid min-w-0 grid-cols-1 gap-3 rounded-lg bg-[var(--md-sys-color-surface-container-low)] p-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1.15fr)_auto]">
        <div>
          <MediaAssetField :model-value="item.assetId" :label="t('creator.game.packageFile')" kind="archive" layout="row" required :test-id="`game-package-file-${index}-${packageIndex}`" @update:model-value="updatePackage(packageIndex, { assetId: $event })" @asset-picked="packagePicked(packageIndex, $event)" />
          <p v-if="issueText(`packages.${packageIndex}.assetId`)" role="alert" class="mt-1 text-xs text-[var(--md-sys-color-error)]">
            {{ issueText(`packages.${packageIndex}.assetId`) }}
          </p>
        </div>
        <div class="grid min-w-0 grid-cols-1 content-start gap-3 sm:grid-cols-2">
          <label class="block space-y-1.5">
            <span class="block text-sm font-medium leading-5">{{ t('creator.game.packageLabel') }}</span>
            <input :value="item.label" maxlength="100" :placeholder="t('creator.game.packageLabelPlaceholder')" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="updatePackage(packageIndex, { label: value($event) })">
          </label>
          <UMdSelect size="md" :disabled="!item.assetId" :model-value="policyOf(item.assetId)" :options="downloadOptions" :label="t('download.settings.permission')" :test-id="`game-package-policy-${index}-${packageIndex}`" @update:model-value="setPackagePolicy(item.assetId, $event)" />
          <UMdSelect size="md" :model-value="item.platform" :options="platformOptions" :label="t('creator.game.platform')" :test-id="`game-package-platform-${index}-${packageIndex}`" @update:model-value="updatePackage(packageIndex, { platform: $event as GamePlatform })" />
          <UMdSelect size="md" :model-value="item.architecture" :options="architectureOptions" :label="t('creator.game.architecture')" :test-id="`game-package-architecture-${index}-${packageIndex}`" @update:model-value="updatePackage(packageIndex, { architecture: $event as GameArchitecture })" />
        </div>
        <div class="flex items-start gap-1 lg:flex-col">
          <button type="button" class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :disabled="packageIndex === 0" :title="t('creator.editor.moveUp')" :aria-label="t('creator.editor.moveUp')" @click="update({ packages: moved(release.packages, packageIndex, -1) })">
            <UIcon name="i-lucide-arrow-up" class="size-4" />
          </button>
          <button type="button" class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :disabled="packageIndex === release.packages.length - 1" :title="t('creator.editor.moveDown')" :aria-label="t('creator.editor.moveDown')" @click="update({ packages: moved(release.packages, packageIndex, 1) })">
            <UIcon name="i-lucide-arrow-down" class="size-4" />
          </button>
          <button type="button" class="grid size-9 place-items-center rounded-full text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]" :title="t('creator.game.removePackage')" :aria-label="t('creator.game.removePackage')" @click="update({ packages: release.packages.filter((_, itemIndex) => itemIndex !== packageIndex) })">
            <UIcon name="i-lucide-trash-2" class="size-4" />
          </button>
        </div>
      </div>
    </section>

    <section class="space-y-3" :aria-label="t('creator.game.linksSection')">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 class="text-sm font-semibold">
            {{ t('creator.game.linksSection') }}
          </h4>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('creator.game.linkPrivacy') }}
          </p>
        </div>
        <button :data-testid="`game-add-link-${index}`" type="button" class="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :disabled="release.links.length >= GAME_LIMITS.linksPerRelease" @click="update({ links: [...release.links, createGameDownloadLink()] })">
          <UIcon name="i-lucide-link" class="size-4" />
          {{ t('creator.game.addLink') }}
        </button>
      </div>
      <div v-for="(link, linkIndex) in release.links" :key="link.key" :data-testid="`game-link-${index}-${linkIndex}`" class="grid min-w-0 grid-cols-1 gap-3 rounded-lg bg-[var(--md-sys-color-surface-container-low)] p-3 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div class="grid min-w-0 grid-cols-1 items-start gap-3 sm:grid-cols-3">
          <label class="block space-y-1.5">
            <span class="block text-sm font-medium leading-5">{{ t('creator.game.linkLabel') }} <span class="text-[var(--md-sys-color-error)]">*</span></span>
            <input :data-testid="`game-link-label-${index}-${linkIndex}`" :value="link.label" maxlength="100" :placeholder="t('creator.game.linkLabelPlaceholder')" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" :aria-invalid="Boolean(issueText(`links.${linkIndex}.label`))" @input="updateLink(linkIndex, { label: value($event) })">
            <span v-if="issueText(`links.${linkIndex}.label`)" role="alert" class="block text-xs text-[var(--md-sys-color-error)]">{{ issueText(`links.${linkIndex}.label`) }}</span>
          </label>
          <label class="block space-y-1.5 sm:col-span-2">
            <span class="block text-sm font-medium leading-5">{{ t('creator.game.linkUrl') }} <span class="text-[var(--md-sys-color-error)]">*</span></span>
            <input :data-testid="`game-link-url-${index}-${linkIndex}`" :value="link.url" type="url" inputmode="url" maxlength="2048" placeholder="https://" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" :aria-invalid="Boolean(issueText(`links.${linkIndex}.url`))" @input="linkUrlChanged(linkIndex, value($event))">
            <span v-if="issueText(`links.${linkIndex}.url`)" role="alert" class="block text-xs text-[var(--md-sys-color-error)]">{{ issueText(`links.${linkIndex}.url`) }}</span>
          </label>
          <UMdSelect size="md" :model-value="link.platform" :options="platformOptions" :label="t('creator.game.platform')" :test-id="`game-link-platform-${index}-${linkIndex}`" @update:model-value="updateLink(linkIndex, { platform: $event as GamePlatform })" />
          <label class="block space-y-1.5">
            <span class="block text-sm font-medium leading-5">{{ t('creator.game.extractionCode') }}</span>
            <input :data-testid="`game-link-code-${index}-${linkIndex}`" :value="link.extractionCode" maxlength="32" autocomplete="off" spellcheck="false" :placeholder="t('creator.game.extractionCodePlaceholder')" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 font-mono text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" :aria-invalid="Boolean(issueText(`links.${linkIndex}.extractionCode`))" @input="updateLink(linkIndex, { extractionCode: value($event) })">
            <span v-if="issueText(`links.${linkIndex}.extractionCode`)" role="alert" class="block text-xs text-[var(--md-sys-color-error)]">{{ issueText(`links.${linkIndex}.extractionCode`) }}</span>
          </label>
          <UMdSelect size="md" :model-value="link.downloadPolicy ?? 'ALLOW'" :options="downloadOptions" :label="t('download.settings.permission')" :test-id="`game-link-policy-${index}-${linkIndex}`" @update:model-value="updateLink(linkIndex, { downloadPolicy: $event as DownloadPolicy })" />
        </div>
        <div class="flex items-start gap-1 lg:flex-col">
          <button type="button" class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :disabled="linkIndex === 0" :title="t('creator.editor.moveUp')" :aria-label="t('creator.editor.moveUp')" @click="update({ links: moved(release.links, linkIndex, -1) })">
            <UIcon name="i-lucide-arrow-up" class="size-4" />
          </button>
          <button type="button" class="grid size-9 place-items-center rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40" :disabled="linkIndex === release.links.length - 1" :title="t('creator.editor.moveDown')" :aria-label="t('creator.editor.moveDown')" @click="update({ links: moved(release.links, linkIndex, 1) })">
            <UIcon name="i-lucide-arrow-down" class="size-4" />
          </button>
          <button type="button" class="grid size-9 place-items-center rounded-full text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]" :title="t('creator.game.removeLink')" :aria-label="t('creator.game.removeLink')" @click="update({ links: release.links.filter((_, itemIndex) => itemIndex !== linkIndex) })">
            <UIcon name="i-lucide-trash-2" class="size-4" />
          </button>
        </div>
      </div>
    </section>
  </article>
</template>
