<script setup lang="ts">
/**
 * 统一精选编排工作台面板（`/admin/operations/curation`）：
 * 将「五大内容分区精选（视频 / 音乐 / 图库 / 文学 / 游戏）」与「社区讨论精选」整合为同一套单列表体验，
 * 统一复用顶部工具栏标签、候选检索弹窗、顺位卡片、编辑推荐语及未保存变更守卫。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRoute, useRouter } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../AdminListToolbar.vue'
import StatusBadge from '../../ui/StatusBadge.vue'
import HeroPickCandidateDialog, { type HeroPickCandidateView } from '../content/HeroPickCandidateDialog.vue'
import EmptyState from '../../ui/EmptyState.vue'
import IconButton from '../../ui/IconButton.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import UnsavedChangesGuard from '../../ui/UnsavedChangesGuard.vue'
import { resolveChannelHeroType, useAdminChannelHeroPicks } from '../../../composables/admin/useAdminChannelHeroPicks'
import {
  MAX_FORUM_HIGHLIGHT_RECOMMENDATION_LENGTH,
  MAX_FORUM_HIGHLIGHT_SLOTS,
  useAdminForumHighlights
} from '../../../composables/admin/useAdminForumHighlights'
import {
  HERO_PICK_CHANNELS,
  MAX_CHANNEL_HERO_PICKS,
  MAX_HERO_RECOMMENDATION_LENGTH
} from '../../../features/content/api/channelHeroPicks'
import type { ContentType } from '../../../features/content/api/taxonomy'
import { formatContentDate } from '../../../features/content/presentation/detailPresentation'
import { safeImageUrl } from '../../../utils/safeUrl'
import { vImageFailure } from '../../../utils/imageFailure'

type CurationTabKey = ContentType | 'COMMUNITY'

interface UnifiedCurationItem {
  kind: 'work' | 'topic'
  id: string
  title: string
  coverUrl: string | null
  publicHref: string
  available: boolean
  rating: string
  recommendation: string
  maxRecommendationLength: number
  authorId?: string
  authorUsername?: string
  authorNickname?: string | null
  summary?: string
  boardName?: string
  authorName?: string
  createdAt?: string
  startsAt?: string | null
  endsAt?: string | null
}

const NS = 'admin.heroPicks'
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

function resolveCurationTab(query: Record<string, unknown>): CurationTabKey {
  const rawScope = Array.isArray(query.scope) ? query.scope[0] : query.scope
  if (typeof rawScope === 'string' && rawScope.trim().toLowerCase() === 'community') {
    return 'COMMUNITY'
  }
  const rawType = Array.isArray(query.type) ? query.type[0] : query.type
  if (typeof rawType === 'string' && rawType.trim().toLowerCase() === 'community') {
    return 'COMMUNITY'
  }
  return resolveChannelHeroType(rawType) ?? 'VIDEO'
}

const initialTab = resolveCurationTab(route.query)
const activeTab = ref<CurationTabKey>(initialTab)
const isCommunityTab = computed(() => activeTab.value === 'COMMUNITY')

const channelState = useAdminChannelHeroPicks(
  initialTab === 'COMMUNITY' ? 'VIDEO' : initialTab,
  { autoLoad: initialTab !== 'COMMUNITY' }
)
const forumState = useAdminForumHighlights({ autoLoad: initialTab === 'COMMUNITY' })

const pendingNavigation = ref<{ kind: 'tab'; tab: CurationTabKey } | { kind: 'reload' } | null>(null)
const failedCovers = ref<Record<string, boolean>>({})
const expandedSchedules = ref<Record<string, boolean>>({})

const tabs = computed<AdminToolbarTab[]>(() => [
  ...HERO_PICK_CHANNELS.map(channel => ({
    key: channel,
    label: t(`creator.types.${channel}.label`)
  })),
  {
    key: 'COMMUNITY',
    label: t(`${NS}.communityTab`)
  }
])

const currentLoaded = computed(() => isCommunityTab.value ? forumState.loaded.value : channelState.loaded.value)
const currentPending = computed(() => isCommunityTab.value ? forumState.pending.value : channelState.pending.value)
const currentSaving = computed(() => isCommunityTab.value ? forumState.saving.value : channelState.saving.value)
const currentError = computed(() => isCommunityTab.value ? forumState.error.value : channelState.error.value)
const currentConflict = computed(() => isCommunityTab.value ? forumState.conflict.value : channelState.conflict.value)
const currentDirty = computed(() => isCommunityTab.value ? forumState.dirty.value : channelState.dirty.value)
const currentIsFull = computed(() => isCommunityTab.value ? forumState.isFull.value : channelState.isFull.value)
const currentHeroSlotCount = computed(() =>
  isCommunityTab.value ? MAX_FORUM_HIGHLIGHT_SLOTS : channelState.heroSlotCount.value
)
const currentMaxPicks = computed(() =>
  isCommunityTab.value ? MAX_FORUM_HIGHLIGHT_SLOTS : MAX_CHANNEL_HERO_PICKS
)

const unifiedItems = computed<UnifiedCurationItem[]>(() => {
  if (isCommunityTab.value) {
    return forumState.items.value.map((slot) => {
      const meta = forumState.topicMetaById.value[slot.topicId]
      return {
        kind: 'topic',
        id: slot.topicId,
        title: slot.title || `#${slot.topicId}`,
        coverUrl: slot.coverImage || null,
        publicHref: `/community/topic/${encodeURIComponent(slot.topicId)}`,
        available: slot.available,
        rating: 'GENERAL',
        recommendation: slot.recommendation,
        maxRecommendationLength: MAX_FORUM_HIGHLIGHT_RECOMMENDATION_LENGTH,
        boardName: meta?.boardName,
        authorName: meta?.authorName,
        createdAt: meta?.createdAt,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt
      }
    })
  }
  return channelState.items.value.map(item => ({
    kind: 'work',
    id: item.articleId,
    title: item.title || t('admin.content.untitled'),
    coverUrl: item.coverUrl,
    publicHref: publicWorkPath(channelState.activeChannel.value, item.articleId),
    available: item.available,
    rating: item.rating,
    recommendation: item.recommendation,
    maxRecommendationLength: MAX_HERO_RECOMMENDATION_LENGTH,
    authorId: item.authorId,
    authorUsername: item.authorUsername,
    authorNickname: item.authorNickname,
    summary: item.summary
  }))
})

const toolbarCountLabel = computed(() =>
  t(`${NS}.slotSummary`, {
    picked: unifiedItems.value.length,
    max: currentMaxPicks.value,
    slots: currentHeroSlotCount.value
  })
)

const addActionLabel = computed(() =>
  t(isCommunityTab.value ? `${NS}.addTopic` : `${NS}.addWork`)
)

const ruleBannerText = computed(() =>
  isCommunityTab.value
    ? t(`${NS}.communityRuleHint`, { slots: MAX_FORUM_HIGHLIGHT_SLOTS })
    : t(`${NS}.ruleHint`, {
      channel: t(`creator.types.${channelState.activeChannel.value}.label`),
      slots: channelState.heroSlotCount.value
    })
)

const emptyTitleText = computed(() =>
  isCommunityTab.value
    ? t(`${NS}.communityEmptyTitle`)
    : t(`${NS}.emptyTitle`, { channel: t(`creator.types.${channelState.activeChannel.value}.label`) })
)

const emptyDescriptionText = computed(() =>
  isCommunityTab.value
    ? t(`${NS}.communityEmptyDescription`)
    : t(`${NS}.emptyDescription`, { slots: channelState.heroSlotCount.value })
)

const footerStatusText = computed(() => {
  if (currentDirty.value) return t(`${NS}.unsavedHint`)
  if (isCommunityTab.value) return t(`${NS}.communityUpToDateHint`)
  return t(`${NS}.upToDateHint`, { version: channelState.version.value })
})

const candidateDialogOpen = computed(() =>
  isCommunityTab.value ? forumState.pickerOpen.value : channelState.pickerOpen.value
)
const candidateKeyword = computed(() =>
  isCommunityTab.value ? forumState.keyword.value : channelState.keyword.value
)
const candidatePickedIds = computed(() =>
  isCommunityTab.value ? forumState.pickedIdSet.value : channelState.pickedIdSet.value
)
const candidateSearching = computed(() =>
  isCommunityTab.value ? forumState.searching.value : channelState.searching.value
)
const candidateError = computed(() =>
  isCommunityTab.value ? forumState.searchError.value : channelState.searchError.value
)
const candidateViews = computed<HeroPickCandidateView[]>(() => {
  if (isCommunityTab.value) {
    return forumState.candidates.value.map((topic) => {
      const metaParts: string[] = []
      if (topic.authorName) metaParts.push(topic.authorName)
      if (topic.createdAt) metaParts.push(formatContentDate(topic.createdAt))
      return {
        id: topic.id,
        title: topic.title,
        coverUrl: topic.coverImage || null,
        badgeText: topic.boardName || null,
        metaText: metaParts.join(' · '),
        replyCount: topic.replyCount ?? 0,
        summary: null
      }
    })
  }
  return channelState.candidates.value.map(work => ({
    id: work.id,
    title: work.title || t('admin.content.untitled'),
    coverUrl: work.coverUrl ?? null,
    metaText: `${work.authorNickname || work.authorUsername} · @${work.authorUsername}`,
    summary: work.summary ?? ''
  }))
})

const pickerDialogTitle = computed(() =>
  isCommunityTab.value
    ? t(`${NS}.communityPicker.title`)
    : t(`${NS}.picker.title`, { channel: t(`creator.types.${channelState.activeChannel.value}.label`) })
)
const pickerDialogDescription = computed(() =>
  isCommunityTab.value
    ? t(`${NS}.communityPicker.description`, { max: MAX_FORUM_HIGHLIGHT_SLOTS })
    : t(`${NS}.picker.description`, { max: MAX_CHANNEL_HERO_PICKS })
)
const pickerSearchPlaceholder = computed(() =>
  t(isCommunityTab.value ? `${NS}.communityPicker.searchPlaceholder` : `${NS}.picker.searchPlaceholder`)
)
const pickerFullHint = computed(() =>
  isCommunityTab.value
    ? t(`${NS}.communityPicker.fullHint`, { max: MAX_FORUM_HIGHLIGHT_SLOTS })
    : t(`${NS}.picker.fullHint`, { max: MAX_CHANNEL_HERO_PICKS })
)
const pickerEmptyText = computed(() =>
  t(isCommunityTab.value ? `${NS}.communityPicker.empty` : `${NS}.picker.empty`)
)

function publicWorkPath(type: ContentType, articleId: string): string {
  const segment = type === 'GAME' ? 'games' : type.toLowerCase()
  return `/${segment}/${encodeURIComponent(articleId)}`
}

function markCoverFailed(src: string) {
  if (src) failedCovers.value = { ...failedCovers.value, [src]: true }
}

function validCover(raw: string | null | undefined): string {
  const url = safeImageUrl(raw)
  return url && !failedCovers.value[url] ? url : ''
}

function readInputValue(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function toLocalDateTimeInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

function isScheduleExpanded(item: UnifiedCurationItem): boolean {
  return Boolean(item.startsAt || item.endsAt || expandedSchedules.value[item.id])
}

function toggleSchedulePanel(id: string) {
  expandedSchedules.value = {
    ...expandedSchedules.value,
    [id]: !expandedSchedules.value[id]
  }
}

function updateItemSchedule(index: number, key: 'startsAt' | 'endsAt', event: Event) {
  const raw = readInputValue(event).trim()
  const iso = raw ? new Date(raw).toISOString() : null
  forumState.updateSchedule(index, key, iso)
}

function clearItemSchedule(index: number, id: string) {
  forumState.clearSchedule(index)
  expandedSchedules.value = { ...expandedSchedules.value, [id]: false }
}

function syncRouteTab(tab: CurationTabKey) {
  const nextQuery: Record<string, unknown> = { ...route.query }
  delete nextQuery.scope
  if (tab === 'VIDEO') {
    delete nextQuery.type
  } else {
    nextQuery.type = tab.toLowerCase()
  }
  void router.replace({ query: nextQuery as Record<string, string | undefined> })
}

function activateTab(next: CurationTabKey, syncQuery = true) {
  activeTab.value = next
  if (syncQuery) syncRouteTab(next)
  if (next === 'COMMUNITY') {
    if (!forumState.loaded.value && !forumState.pending.value) {
      void forumState.load()
    }
  } else if (!channelState.loaded.value || channelState.activeChannel.value !== next) {
    void channelState.load(next)
  }
}

function parseTabKey(rawKey: string): CurationTabKey | null {
  if (rawKey === 'COMMUNITY') return 'COMMUNITY'
  return resolveChannelHeroType(rawKey)
}

function requestTabSwitch(rawKey: string) {
  const next = parseTabKey(rawKey)
  if (!next || next === activeTab.value || currentSaving.value) return
  if (currentDirty.value) {
    pendingNavigation.value = { kind: 'tab', tab: next }
    return
  }
  activateTab(next)
}

function reloadCurrentTab() {
  if (isCommunityTab.value) {
    void forumState.load()
  } else {
    void channelState.load(channelState.activeChannel.value)
  }
}

function confirmDiscardAndProceed() {
  const action = pendingNavigation.value
  pendingNavigation.value = null
  if (!action) return
  if (action.kind === 'tab') {
    if (isCommunityTab.value) forumState.resetDraft()
    else channelState.resetDraft()
    activateTab(action.tab)
    return
  }
  reloadCurrentTab()
}

function openPicker() {
  if (isCommunityTab.value) forumState.openPicker()
  else channelState.openPicker()
}

function closePicker() {
  if (isCommunityTab.value) forumState.closePicker()
  else channelState.closePicker()
}

function updatePickerKeyword(value: string) {
  if (isCommunityTab.value) forumState.keyword.value = value
  else channelState.keyword.value = value
}

function searchPickerCandidates(value: string) {
  if (isCommunityTab.value) void forumState.searchCandidates(value)
  else void channelState.searchCandidates(value)
}

function selectPickerCandidate(id: string) {
  if (isCommunityTab.value) {
    const topic = forumState.candidates.value.find(item => item.id === id)
    if (topic) forumState.addCandidate(topic)
    return
  }
  const work = channelState.candidates.value.find(item => item.id === id)
  if (work) channelState.addCandidate(work)
}

function deselectPickerCandidate(id: string) {
  if (isCommunityTab.value) forumState.removeCandidate(id)
  else channelState.removeCandidate(id)
}

function moveItem(index: number, delta: -1 | 1) {
  if (isCommunityTab.value) forumState.movePick(index, delta)
  else channelState.movePick(index, delta)
}

function removeItem(index: number) {
  if (isCommunityTab.value) forumState.removePick(index)
  else channelState.removePick(index)
}

function updateItemRecommendation(index: number, value: string) {
  if (isCommunityTab.value) forumState.updateRecommendation(index, value)
  else channelState.updateRecommendation(index, value)
}

function resetCurrentDraft() {
  if (isCommunityTab.value) forumState.resetDraft()
  else channelState.resetDraft()
}

function saveCurrentTab() {
  if (isCommunityTab.value) void forumState.save()
  else void channelState.save()
}

watch(
  () => [route.query.type, route.query.scope] as const,
  () => {
    const resolved = resolveCurationTab(route.query)
    if (resolved !== activeTab.value && !currentDirty.value) {
      activateTab(resolved, false)
    }
  }
)
</script>

<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-hero-picks-page" class="space-y-4 pb-8">
    <PageHeader
      icon="i-lucide-gallery-horizontal-end"
      :title="t(`${NS}.title`)"
      :description="t(`${NS}.description`)"
    >
      <template #actions>
        <md-filled-button
          type="button"
          :disabled="currentPending || currentSaving || currentIsFull"
          data-testid="hero-picks-open-picker"
          @click="openPicker"
        >
          <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
          {{ addActionLabel }}
        </md-filled-button>
      </template>
    </PageHeader>

    <AdminListToolbar
      :tabs="tabs"
      :active-key="activeTab"
      :tabs-label="t(`${NS}.channelTabsLabel`)"
      :pending="currentPending"
      :searchable="false"
      test-id="admin-hero-picks-toolbar"
      @update:active-key="requestTabSwitch"
    />

    <div
      data-testid="hero-picks-rule-banner"
      class="admin-surface-card flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 text-xs text-[var(--md-sys-color-on-surface-variant)]"
    >
      <div class="flex min-w-0 flex-1 items-center gap-2.5">
        <UIcon name="i-lucide-sparkles" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
        <p class="min-w-0 flex-1 leading-relaxed">
          {{ ruleBannerText }}
        </p>
      </div>
      <StatusBadge size="sm" tone="info" :label="toolbarCountLabel" />
    </div>

    <div
      v-if="currentConflict"
      role="alert"
      data-testid="hero-picks-conflict-banner"
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--md-sys-color-error-container)] px-4 py-3 text-sm text-[var(--md-sys-color-on-error-container)]"
    >
      <div class="flex items-center gap-2.5">
        <UIcon name="i-lucide-alert-triangle" class="size-4 shrink-0" />
        <span>{{ currentError || t(`${NS}.conflictHint`) }}</span>
      </div>
      <md-filled-tonal-button
        type="button"
        data-testid="hero-picks-conflict-reload"
        @click="reloadCurrentTab"
      >
        {{ t(`${NS}.reloadLatest`) }}
      </md-filled-tonal-button>
    </div>
    <p
      v-else-if="currentError && currentLoaded"
      role="alert"
      data-testid="hero-picks-error"
      class="rounded-2xl bg-[var(--md-sys-color-error-container)] px-4 py-3 text-sm text-[var(--md-sys-color-on-error-container)]"
    >
      {{ currentError }}
    </p>

    <LoadErrorState
      v-if="!currentLoaded && currentError"
      :message="currentError"
      :pending="currentPending"
      @retry="reloadCurrentTab"
    />

    <div v-else-if="!currentLoaded && currentPending" class="space-y-3">
      <div v-for="skeleton in 3" :key="skeleton" class="ef-shimmer h-36 rounded-2xl" />
    </div>

    <EmptyState
      v-else-if="!unifiedItems.length"
      data-testid="hero-picks-empty"
      icon="i-lucide-gallery-horizontal-end"
      :title="emptyTitleText"
      :message="emptyDescriptionText"
    >
      <template #actions>
        <md-filled-tonal-button
          type="button"
          data-testid="hero-picks-empty-add"
          @click="openPicker"
        >
          <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
          {{ addActionLabel }}
        </md-filled-tonal-button>
      </template>
    </EmptyState>

    <ol v-else class="space-y-3" data-testid="hero-picks-list">
      <li
        v-for="(item, index) in unifiedItems"
        :key="`${activeTab}-${item.id}`"
        :data-testid="`hero-pick-item-${item.id}`"
        class="admin-surface-card p-4 transition-colors sm:p-5"
      >
        <div class="flex flex-col gap-4 lg:flex-row lg:items-start">
          <div class="flex items-center justify-between gap-2 lg:w-28 lg:shrink-0 lg:flex-col lg:items-start">
            <StatusBadge
              size="sm"
              :tone="index < currentHeroSlotCount ? 'info' : 'neutral'"
              :label="index < currentHeroSlotCount
                ? t(`${NS}.primarySlot`, { position: index + 1 })
                : t(`${NS}.reserveSlot`, { position: index + 1 })"
            />
            <div class="inline-flex items-center gap-0.5">
              <IconButton
                icon="i-lucide-arrow-up"
                :label="t(`${NS}.moveUp`)"
                :disabled="index === 0 || currentSaving || currentPending"
                :data-testid="`hero-pick-up-${item.id}`"
                @click="moveItem(index, -1)"
              />
              <IconButton
                icon="i-lucide-arrow-down"
                :label="t(`${NS}.moveDown`)"
                :disabled="index === unifiedItems.length - 1 || currentSaving || currentPending"
                :data-testid="`hero-pick-down-${item.id}`"
                @click="moveItem(index, 1)"
              />
            </div>
          </div>

          <div class="min-w-0 flex-1 space-y-3">
            <div class="flex flex-wrap items-start gap-3.5">
              <div class="h-16 w-28 shrink-0 overflow-hidden rounded-xl bg-[var(--md-sys-color-surface-container)]">
                <img
                  v-if="validCover(item.coverUrl)"
                  :key="validCover(item.coverUrl)"
                  v-image-failure="markCoverFailed"
                  :src="validCover(item.coverUrl)"
                  alt=""
                  loading="lazy"
                  decoding="async"
                  class="size-full object-cover"
                >
                <div v-else class="grid size-full place-items-center text-[var(--md-sys-color-outline)]">
                  <UIcon name="i-lucide-image-off" class="size-5" />
                </div>
              </div>

              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <NuxtLink
                    :to="item.publicHref"
                    target="_blank"
                    class="group inline-flex min-w-0 items-center gap-1.5 text-sm font-semibold text-[var(--md-sys-color-on-surface)] hover:text-[var(--md-sys-color-primary)]"
                  >
                    <span class="truncate">{{ item.title }}</span>
                    <UIcon name="i-lucide-arrow-up-right" class="size-3.5 shrink-0 opacity-60 transition-opacity group-hover:opacity-100" />
                  </NuxtLink>
                  <span class="font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">#{{ item.id }}</span>
                  <StatusBadge
                    v-if="item.rating !== 'GENERAL'"
                    size="sm"
                    tone="warning"
                    :label="item.rating"
                  />
                  <StatusBadge
                    v-if="item.kind === 'topic' && (item.startsAt || item.endsAt)"
                    size="sm"
                    tone="info"
                    :label="t(`${NS}.scheduleActiveBadge`)"
                  />
                  <StatusBadge
                    v-if="!item.available"
                    size="sm"
                    tone="danger"
                    :label="t(`${NS}.unavailableBadge`)"
                    :data-testid="`hero-pick-unavailable-${item.id}`"
                  />
                </div>

                <template v-if="item.kind === 'work'">
                  <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                    <NuxtLink :to="`/admin/users/${item.authorId}`" class="hover:text-[var(--md-sys-color-primary)]">
                      {{ item.authorNickname || item.authorUsername }}（{{ '@' + item.authorUsername }}）
                    </NuxtLink>
                  </div>

                  <p class="mt-1.5 line-clamp-1 text-xs text-[var(--md-sys-color-on-surface-variant)]" :data-testid="`hero-pick-author-summary-${item.id}`">
                    {{ t(`${NS}.authorSummaryPrefix`) }}{{ item.summary || t('admin.content.noSummary') }}
                  </p>
                </template>
                <div v-else class="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  <span
                    v-if="item.boardName"
                    class="inline-flex items-center rounded-md bg-[var(--md-sys-color-secondary-container)] px-1.5 py-0.5 text-[11px] leading-none font-medium text-[var(--md-sys-color-on-secondary-container)]"
                  >
                    {{ item.boardName }}
                  </span>
                  <span>{{ item.authorName || t(`${NS}.communityTopicMeta`) }}</span>
                  <span v-if="item.createdAt" class="tabular-nums">{{ formatContentDate(item.createdAt) }}</span>
                </div>
              </div>

              <md-text-button
                type="button"
                class="ui-danger-action-text"
                :disabled="currentSaving || currentPending"
                :data-testid="`hero-pick-remove-${item.id}`"
                @click="removeItem(index)"
              >
                <UIcon slot="icon" name="i-lucide-trash-2" class="size-4" />
                {{ t(`${NS}.remove`) }}
              </md-text-button>
            </div>

            <p v-if="!item.available" class="rounded-xl bg-[var(--md-sys-color-error-container)] px-3 py-2 text-xs text-[var(--md-sys-color-on-error-container)]">
              {{ t(item.kind === 'topic' ? `${NS}.communityUnavailableHint` : `${NS}.unavailableHint`) }}
            </p>

            <div>
              <md-outlined-text-field
                type="textarea"
                rows="2"
                class="w-full"
                :maxlength="String(item.maxRecommendationLength)"
                :label="t(`${NS}.recommendationLabel`)"
                :placeholder="t(item.kind === 'topic' ? `${NS}.communityRecommendationPlaceholder` : `${NS}.recommendationPlaceholder`)"
                :supporting-text="t(item.kind === 'topic' ? `${NS}.communityRecommendationHint` : `${NS}.recommendationHint`)"
                :value="item.recommendation"
                :disabled="currentSaving || currentPending"
                :data-testid="`hero-pick-recommendation-${item.id}`"
                @input="updateItemRecommendation(index, readInputValue($event))"
              />
            </div>

            <div v-if="item.kind === 'topic'" class="space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <md-text-button
                  type="button"
                  :disabled="currentSaving || currentPending"
                  :data-testid="`hero-pick-schedule-toggle-${item.id}`"
                  @click="toggleSchedulePanel(item.id)"
                >
                  <UIcon slot="icon" name="i-lucide-calendar-clock" class="size-4" />
                  {{ t(`${NS}.scheduleToggle`) }}
                </md-text-button>
                <md-text-button
                  v-if="item.startsAt || item.endsAt"
                  type="button"
                  :disabled="currentSaving || currentPending"
                  :data-testid="`hero-pick-schedule-clear-${item.id}`"
                  @click="clearItemSchedule(index, item.id)"
                >
                  {{ t(`${NS}.scheduleClear`) }}
                </md-text-button>
              </div>

              <div v-if="isScheduleExpanded(item)" class="grid gap-3 sm:grid-cols-2" :data-testid="`hero-pick-schedule-panel-${item.id}`">
                <md-outlined-text-field
                  type="datetime-local"
                  :label="t('forum.highlight.startsAt')"
                  :supporting-text="t('forum.highlight.startsAtHint')"
                  :value="toLocalDateTimeInput(item.startsAt)"
                  class="min-w-0 w-full"
                  :disabled="currentSaving || currentPending"
                  :data-testid="`hero-pick-starts-${item.id}`"
                  @input="updateItemSchedule(index, 'startsAt', $event)"
                />
                <md-outlined-text-field
                  type="datetime-local"
                  :label="t('forum.highlight.endsAt')"
                  :supporting-text="t('forum.highlight.endsAtHint')"
                  :value="toLocalDateTimeInput(item.endsAt)"
                  class="min-w-0 w-full"
                  :disabled="currentSaving || currentPending"
                  :data-testid="`hero-pick-ends-${item.id}`"
                  @input="updateItemSchedule(index, 'endsAt', $event)"
                />
              </div>
            </div>
          </div>
        </div>
      </li>
    </ol>

    <div
      v-if="currentLoaded && (unifiedItems.length > 0 || currentDirty)"
      data-testid="hero-picks-footer"
      class="admin-surface-card flex flex-wrap items-center justify-between gap-3 px-4 py-3"
    >
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ footerStatusText }}
      </p>
      <div class="flex items-center gap-2">
        <md-text-button
          type="button"
          :disabled="!currentDirty || currentSaving || currentPending"
          data-testid="hero-picks-reset"
          @click="resetCurrentDraft"
        >
          {{ t(`${NS}.resetChanges`) }}
        </md-text-button>
        <md-filled-button
          type="button"
          :disabled="!currentDirty || currentSaving || currentPending || currentConflict"
          data-testid="hero-picks-save"
          @click="saveCurrentTab"
        >
          {{ t(currentSaving ? `${NS}.saving` : `${NS}.save`) }}
        </md-filled-button>
      </div>
    </div>

    <HeroPickCandidateDialog
      :open="candidateDialogOpen"
      :title="pickerDialogTitle"
      :description="pickerDialogDescription"
      :search-placeholder="pickerSearchPlaceholder"
      :full-hint="pickerFullHint"
      :empty-text="pickerEmptyText"
      :keyword="candidateKeyword"
      :candidates="candidateViews"
      :picked-ids="candidatePickedIds"
      :searching="candidateSearching"
      :error="candidateError"
      :full="currentIsFull"
      @close="closePicker"
      @update:keyword="updatePickerKeyword"
      @search="searchPickerCandidates"
      @select="selectPickerCandidate"
      @deselect="deselectPickerCandidate"
    />

    <ModalDialog
      :open="pendingNavigation !== null"
      icon="i-lucide-triangle-alert"
      :title="t(`${NS}.discardDialog.title`)"
      @close="pendingNavigation = null"
    >
      <p class="ui-dialog-lead">
        {{ t(`${NS}.discardDialog.message`) }}
      </p>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="pendingNavigation = null">
          {{ t('admin.common.cancel') }}
        </button>
        <button type="button" data-testid="hero-picks-confirm-discard" class="ui-dialog-btn ui-dialog-btn--danger" @click="confirmDiscardAndProceed">
          {{ t(`${NS}.discardDialog.confirm`) }}
        </button>
      </template>
    </ModalDialog>

    <UnsavedChangesGuard :dirty="channelState.dirty.value || forumState.dirty.value" />
  </section>
</template>

<style scoped>
/* 继承全局 admin-surface-card 与 ui-dialog-* 样式 */
</style>
