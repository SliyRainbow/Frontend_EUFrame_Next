<script setup lang="ts">
/**
 * 游戏投稿的组成：游戏信息（开发者、引擎、首发日期）与按版本组织的下载资源。
 * 支持的网盘由站点设置给出，这里只用来提示作者；是否放行以后端校验为准。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import GameReleaseCard from './GameReleaseCard.vue'
import GameShowcaseEditor from './GameShowcaseEditor.vue'
import {
  createGameRelease,
  type ContentDraftValidationIssue,
  type GameReleaseDraft,
  type GameShowcaseMediaDraft
} from '../../../features/content/model/draft'
import type { ContentDownloadSettings, DownloadPolicy } from '../../../features/content/model/downloadSettings'
import { GAME_LIMITS, knownLinkHostName } from '../../../features/content/model/game'

const props = withDefaults(defineProps<{
  developer: string
  engine: string
  releaseDate: string
  media?: GameShowcaseMediaDraft[]
  coverAssetId?: string
  releases: GameReleaseDraft[]
  issues: ContentDraftValidationIssue[]
  /** 站点允许的网盘域名（公开站点设置） */
  linkHosts: readonly string[]
  downloadSettings?: ContentDownloadSettings
}>(), {
  media: () => [],
  coverAssetId: '',
  downloadSettings: undefined
})

const emit = defineEmits<{
  'update:developer': [value: string]
  'update:engine': [value: string]
  'update:releaseDate': [value: string]
  'update:media': [media: GameShowcaseMediaDraft[]]
  'update:coverAssetId': [assetId: string]
  'update:releases': [releases: GameReleaseDraft[]]
  'update:downloadPolicy': [assetId: string, policy: DownloadPolicy]
}>()

const { t, locale } = useI18n()
const listIssue = computed(() => props.issues.find(issue => issue.path === 'game.releases'))
/** 白名单里认得名字的网盘按名字列出（同名合并），其余列域名 */
const supportedHosts = computed(() => {
  const names = [...new Set(props.linkHosts.map(host => knownLinkHostName(host) || host))]
  return names.length ? new Intl.ListFormat(locale.value, { type: 'conjunction' }).format(names) : ''
})

function addRelease() {
  if (props.releases.length >= GAME_LIMITS.releases) return
  emit('update:releases', [...props.releases, createGameRelease()])
}

function updateRelease(index: number, release: GameReleaseDraft) {
  emit('update:releases', props.releases.map((item, itemIndex) => itemIndex === index ? release : item))
}

function moveRelease(index: number, direction: -1 | 1) {
  const target = index + direction
  if (target < 0 || target >= props.releases.length) return
  const next = [...props.releases]
  const [release] = next.splice(index, 1)
  if (release) next.splice(target, 0, release)
  emit('update:releases', next)
}

function removeRelease(index: number) {
  emit('update:releases', props.releases.filter((_, itemIndex) => itemIndex !== index))
}

function value(event: Event): string {
  return (event.target as HTMLInputElement).value
}
</script>

<template>
  <section data-testid="game-content-editor" class="space-y-8">
    <div class="space-y-4">
      <header>
        <h2 class="text-base font-semibold">
          {{ t('creator.game.infoSection') }}
        </h2>
        <p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('creator.game.infoDescription') }}
        </p>
      </header>
      <div class="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-3">
        <label class="block space-y-1.5">
          <span class="block text-sm font-medium leading-5">{{ t('creator.game.developer') }}</span>
          <input data-testid="game-developer" :value="developer" maxlength="200" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="emit('update:developer', value($event))">
        </label>
        <label class="block space-y-1.5">
          <span class="block text-sm font-medium leading-5">{{ t('creator.game.engine') }}</span>
          <input data-testid="game-engine" :value="engine" maxlength="100" :placeholder="t('creator.game.enginePlaceholder')" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="emit('update:engine', value($event))">
        </label>
        <label class="block space-y-1.5">
          <span class="block text-sm font-medium leading-5">{{ t('creator.game.releaseDate') }}</span>
          <input :value="releaseDate" type="date" class="h-11 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" @input="emit('update:releaseDate', value($event))">
        </label>
      </div>
    </div>

    <GameShowcaseEditor
      :media="media"
      :cover-asset-id="coverAssetId"
      :issues="issues"
      @update:media="emit('update:media', $event)"
      @update:cover-asset-id="emit('update:coverAssetId', $event)"
    />

    <div class="space-y-4">
      <header class="flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0">
          <h2 class="text-base font-semibold">
            {{ t('creator.game.releasesSection') }}
          </h2>
          <p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('creator.game.releasesDescription') }}
          </p>
          <p v-if="supportedHosts" data-testid="game-supported-hosts" class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('creator.game.supportedHosts', { names: supportedHosts }) }}
          </p>
        </div>
        <button data-testid="game-add-release" type="button" class="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-sys-color-secondary-container)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-secondary-container)] disabled:opacity-40" :disabled="releases.length >= GAME_LIMITS.releases" @click="addRelease">
          <UIcon name="i-lucide-plus" class="size-4" />
          {{ t('creator.game.addRelease') }}
        </button>
      </header>

      <p v-if="listIssue" data-testid="game-releases-issue" role="alert" class="text-sm text-[var(--md-sys-color-error)]">
        {{ t(`creator.game.issues.${listIssue.code}`, { releases: GAME_LIMITS.releases, packages: GAME_LIMITS.packages }) }}
      </p>

      <div v-if="releases.length" class="space-y-4">
        <GameReleaseCard
          v-for="(release, index) in releases"
          :key="release.key"
          :release="release"
          :index="index"
          :count="releases.length"
          :issues="issues"
          :download-settings="downloadSettings"
          @update:release="updateRelease(index, $event)"
          @update:download-policy="(assetId, policy) => emit('update:downloadPolicy', assetId, policy)"
          @move="moveRelease(index, $event)"
          @remove="removeRelease(index)"
        />
      </div>
      <button v-else data-testid="game-empty-add" type="button" class="flex min-h-24 w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-4 text-sm" @click="addRelease">
        <span class="inline-flex items-center gap-2 font-semibold text-[var(--md-sys-color-primary)]"><UIcon name="i-lucide-circle-plus" class="size-5" />{{ t('creator.game.addFirstRelease') }}</span>
        <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('creator.game.emptyReleases') }}</span>
      </button>
    </div>
  </section>
</template>
