<script setup lang="ts">
/**
 * 分区精选（Hero 板块编排）页面：供编辑与管理员按内容分区主动挑选推荐作品、调整展示顺位并撰写推荐语。
 */
import { computed, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRouter } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../../../components/admin/AdminListToolbar.vue'
import AdminStatusBadge from '../../../components/admin/AdminStatusBadge.vue'
import HeroPickCandidateDialog from '../../../components/admin/content/HeroPickCandidateDialog.vue'
import IconButton from '../../../components/ui/IconButton.vue'
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import UnsavedChangesGuard from '../../../components/ui/UnsavedChangesGuard.vue'
import { resolveChannelHeroType, useAdminChannelHeroPicks } from '../../../composables/admin/useAdminChannelHeroPicks'
import { useSeo } from '../../../composables/ui/useSeo'
import {
  HERO_PICK_CHANNELS,
  MAX_CHANNEL_HERO_PICKS,
  MAX_HERO_RECOMMENDATION_LENGTH
} from '../../../features/content/api/channel-hero-picks'
import type { ContentType } from '../../../features/content/api/content-taxonomy'
import type { AdminContentItem } from '../../../features/content/model/content-review'

definePageMeta({ layout: 'admin', middleware: ['admin'] })

const NS = 'admin.heroPicks'
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const initialChannel = resolveChannelHeroType(route.query.type) ?? 'VIDEO'
const state = useAdminChannelHeroPicks(initialChannel)

useSeo({ title: () => t(`${NS}.title`), robots: 'noindex,nofollow' })

const pendingNavigation = ref<{ kind: 'channel'; channel: ContentType } | { kind: 'reload' } | null>(null)

const tabs = computed<AdminToolbarTab[]>(() =>
  HERO_PICK_CHANNELS.map(channel => ({
    key: channel,
    label: t(`creator.types.${channel}.label`)
  }))
)

const toolbarCountLabel = computed(() =>
  t(`${NS}.slotSummary`, {
    picked: state.items.value.length,
    max: MAX_CHANNEL_HERO_PICKS,
    slots: state.heroSlotCount.value
  })
)

function publicWorkPath(type: ContentType, articleId: string): string {
  const segment = type === 'GAME' ? 'games' : type.toLowerCase()
  return `/${segment}/${encodeURIComponent(articleId)}`
}

function readInputValue(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function syncRouteChannel(channel: ContentType) {
  void router.replace({
    query: {
      ...route.query,
      type: channel === 'VIDEO' ? undefined : channel.toLowerCase()
    }
  })
}

function requestChannelSwitch(rawKey: string) {
  const next = resolveChannelHeroType(rawKey)
  if (!next || next === state.activeChannel.value || state.saving.value) return
  if (state.dirty.value) {
    pendingNavigation.value = { kind: 'channel', channel: next }
    return
  }
  syncRouteChannel(next)
  void state.load(next)
}

function requestReload() {
  if (state.saving.value || state.pending.value) return
  if (state.dirty.value && !state.conflict.value) {
    pendingNavigation.value = { kind: 'reload' }
    return
  }
  void state.load(state.activeChannel.value)
}

function confirmDiscardAndProceed() {
  const action = pendingNavigation.value
  pendingNavigation.value = null
  if (!action) return
  if (action.kind === 'channel') {
    syncRouteChannel(action.channel)
    void state.load(action.channel)
    return
  }
  void state.load(state.activeChannel.value)
}

function onSelectCandidate(work: AdminContentItem) {
  const added = state.addCandidate(work)
  if (added && state.isFull.value) {
    state.closePicker()
  }
}

watch(() => route.query.type, (rawType) => {
  const resolved = resolveChannelHeroType(rawType) ?? 'VIDEO'
  if (resolved !== state.activeChannel.value && !state.dirty.value) {
    void state.load(resolved)
  }
})
</script>

<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-hero-picks-page" class="space-y-5 pb-8">
    <PageHeader icon="i-lucide-award" :title="t(`${NS}.title`)" :description="t(`${NS}.description`)">
      <template #actions>
        <md-filled-button
          type="button"
          :disabled="state.pending.value || state.saving.value || state.isFull.value"
          data-testid="hero-picks-open-picker"
          @click="state.openPicker"
        >
          <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
          {{ t(`${NS}.addWork`) }}
        </md-filled-button>
      </template>
    </PageHeader>

    <AdminListToolbar
      :tabs="tabs"
      :active-key="state.activeChannel.value"
      :tabs-label="t(`${NS}.channelTabsLabel`)"
      :count-label="toolbarCountLabel"
      :pending="state.pending.value"
      :searchable="false"
      test-id="admin-hero-picks-toolbar"
      @update:active-key="requestChannelSwitch"
      @refresh="requestReload"
    />

    <div
      data-testid="hero-picks-rule-banner"
      class="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--md-sys-color-outline-variant)]/55 bg-[var(--md-sys-color-surface-container-low)] px-4 py-3 text-xs text-[var(--md-sys-color-on-surface-variant)]"
    >
      <UIcon name="i-lucide-sparkles" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
      <p class="min-w-0 flex-1 leading-relaxed">
        {{ t(`${NS}.ruleHint`, { channel: t(`creator.types.${state.activeChannel.value}.label`), slots: state.heroSlotCount.value }) }}
      </p>
    </div>

    <div
      v-if="state.conflict.value"
      role="alert"
      data-testid="hero-picks-conflict-banner"
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--md-sys-color-error)]/40 bg-[var(--md-sys-color-error-container)]/50 px-4 py-3 text-sm text-[var(--md-sys-color-on-error-container)]"
    >
      <div class="flex items-center gap-2.5">
        <UIcon name="i-lucide-alert-triangle" class="size-4 shrink-0" />
        <span>{{ state.error.value || t(`${NS}.conflictHint`) }}</span>
      </div>
      <md-filled-tonal-button
        type="button"
        data-testid="hero-picks-conflict-reload"
        @click="state.load(state.activeChannel.value)"
      >
        {{ t(`${NS}.reloadLatest`) }}
      </md-filled-tonal-button>
    </div>
    <p
      v-else-if="state.error.value && state.loaded.value"
      role="alert"
      data-testid="hero-picks-error"
      class="rounded-2xl border border-[var(--md-sys-color-error)]/35 bg-[var(--md-sys-color-error-container)]/40 px-4 py-3 text-sm text-[var(--md-sys-color-on-error-container)]"
    >
      {{ state.error.value }}
    </p>

    <LoadErrorState
      v-if="!state.loaded.value && state.error.value"
      :message="state.error.value"
      :pending="state.pending.value"
      @retry="state.load(state.activeChannel.value)"
    />

    <div v-else-if="!state.loaded.value && state.pending.value" class="space-y-3">
      <div v-for="skeleton in 3" :key="skeleton" class="ef-shimmer h-40 rounded-3xl" />
    </div>

    <div
      v-else-if="!state.items.value.length"
      data-testid="hero-picks-empty"
      class="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-6 py-14 text-center"
    >
      <div class="grid size-12 place-items-center rounded-2xl bg-[var(--md-sys-color-primary-container)]/65 text-[var(--md-sys-color-on-primary-container)]">
        <UIcon name="i-lucide-award" class="size-6" />
      </div>
      <h2 class="mt-4 text-base font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ t(`${NS}.emptyTitle`, { channel: t(`creator.types.${state.activeChannel.value}.label`) }) }}
      </h2>
      <p class="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t(`${NS}.emptyDescription`, { slots: state.heroSlotCount.value }) }}
      </p>
      <md-filled-tonal-button
        type="button"
        class="mt-5"
        data-testid="hero-picks-empty-add"
        @click="state.openPicker"
      >
        <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
        {{ t(`${NS}.addWork`) }}
      </md-filled-tonal-button>
    </div>

    <ol v-else class="space-y-3.5" data-testid="hero-picks-list">
      <li
        v-for="(item, index) in state.items.value"
        :key="item.articleId"
        :data-testid="`hero-pick-item-${item.articleId}`"
        class="rounded-3xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-low)] p-4 transition-colors sm:p-5"
      >
        <div class="flex flex-col gap-4 lg:flex-row lg:items-start">
          <div class="flex items-center justify-between gap-2 lg:w-28 lg:shrink-0 lg:flex-col lg:items-start">
            <AdminStatusBadge
              size="sm"
              :tone="index < state.heroSlotCount.value ? 'info' : 'neutral'"
              :label="index < state.heroSlotCount.value
                ? t(`${NS}.primarySlot`, { position: index + 1 })
                : t(`${NS}.reserveSlot`, { position: index + 1 })"
            />
            <div class="inline-flex items-center gap-0.5">
              <IconButton
                icon="i-lucide-arrow-up"
                :label="t(`${NS}.moveUp`)"
                :disabled="index === 0 || state.saving.value || state.pending.value"
                :data-testid="`hero-pick-up-${item.articleId}`"
                @click="state.movePick(index, -1)"
              />
              <IconButton
                icon="i-lucide-arrow-down"
                :label="t(`${NS}.moveDown`)"
                :disabled="index === state.items.value.length - 1 || state.saving.value || state.pending.value"
                :data-testid="`hero-pick-down-${item.articleId}`"
                @click="state.movePick(index, 1)"
              />
            </div>
          </div>

          <div class="min-w-0 flex-1 space-y-3.5">
            <div class="flex flex-wrap items-start gap-3.5">
              <div class="h-18 w-32 shrink-0 overflow-hidden rounded-2xl border border-[var(--md-sys-color-outline-variant)]/55 bg-[var(--md-sys-color-surface-container)]">
                <img v-if="item.coverUrl" :src="item.coverUrl" alt="" loading="lazy" decoding="async" class="size-full object-cover">
                <div v-else class="grid size-full place-items-center text-[var(--md-sys-color-outline)]">
                  <UIcon name="i-lucide-image-off" class="size-5" />
                </div>
              </div>

              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <NuxtLink
                    :to="publicWorkPath(state.activeChannel.value, item.articleId)"
                    target="_blank"
                    class="group inline-flex min-w-0 items-center gap-1.5 text-base font-semibold text-[var(--md-sys-color-on-surface)] hover:text-[var(--md-sys-color-primary)]"
                  >
                    <span class="truncate">{{ item.title || t('admin.content.untitled') }}</span>
                    <UIcon name="i-lucide-arrow-up-right" class="size-3.5 shrink-0 opacity-60 transition-opacity group-hover:opacity-100" />
                  </NuxtLink>
                  <span class="font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">#{{ item.articleId }}</span>
                  <AdminStatusBadge
                    v-if="item.rating !== 'GENERAL'"
                    size="sm"
                    tone="warning"
                    :label="item.rating"
                  />
                  <AdminStatusBadge
                    v-if="!item.available"
                    size="sm"
                    tone="danger"
                    :label="t(`${NS}.unavailableBadge`)"
                    :data-testid="`hero-pick-unavailable-${item.articleId}`"
                  />
                </div>

                <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  <NuxtLink :to="`/admin/users/${item.authorId}`" class="hover:text-[var(--md-sys-color-primary)]">
                    {{ item.authorNickname || item.authorUsername }}（{{ '@' + item.authorUsername }}）
                  </NuxtLink>
                </div>

                <p class="mt-1.5 line-clamp-1 text-xs text-[var(--md-sys-color-on-surface-variant)]/85" :data-testid="`hero-pick-author-summary-${item.articleId}`">
                  {{ t(`${NS}.authorSummaryPrefix`) }}{{ item.summary || t('admin.content.noSummary') }}
                </p>
              </div>

              <md-text-button
                type="button"
                :disabled="state.saving.value || state.pending.value"
                :data-testid="`hero-pick-remove-${item.articleId}`"
                @click="state.removePick(index)"
              >
                <UIcon slot="icon" name="i-lucide-trash-2" class="size-4" />
                {{ t(`${NS}.remove`) }}
              </md-text-button>
            </div>

            <p v-if="!item.available" class="rounded-xl bg-[var(--md-sys-color-error-container)]/45 px-3 py-2 text-xs text-[var(--md-sys-color-on-error-container)]">
              {{ t(`${NS}.unavailableHint`) }}
            </p>

            <div>
              <md-outlined-text-field
                type="textarea"
                rows="2"
                class="w-full"
                :maxlength="String(MAX_HERO_RECOMMENDATION_LENGTH)"
                :label="t(`${NS}.recommendationLabel`)"
                :placeholder="t(`${NS}.recommendationPlaceholder`)"
                :supporting-text="t(`${NS}.recommendationHint`)"
                :value="item.recommendation"
                :disabled="state.saving.value || state.pending.value"
                :data-testid="`hero-pick-recommendation-${item.articleId}`"
                @input="state.updateRecommendation(index, readInputValue($event))"
              />
            </div>
          </div>
        </div>
      </li>
    </ol>

    <div
      v-if="state.loaded.value && (state.items.value.length > 0 || state.dirty.value)"
      data-testid="hero-picks-footer"
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container)] px-4 py-3"
    >
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ state.dirty.value ? t(`${NS}.unsavedHint`) : t(`${NS}.upToDateHint`, { version: state.version.value }) }}
      </p>
      <div class="flex items-center gap-2">
        <md-text-button
          type="button"
          :disabled="!state.dirty.value || state.saving.value || state.pending.value"
          data-testid="hero-picks-reset"
          @click="state.resetDraft"
        >
          {{ t(`${NS}.resetChanges`) }}
        </md-text-button>
        <md-filled-button
          type="button"
          :disabled="!state.dirty.value || state.saving.value || state.pending.value || state.conflict.value"
          data-testid="hero-picks-save"
          @click="state.save"
        >
          {{ t(state.saving.value ? `${NS}.saving` : `${NS}.save`) }}
        </md-filled-button>
      </div>
    </div>

    <HeroPickCandidateDialog
      :open="state.pickerOpen.value"
      :channel="state.activeChannel.value"
      :keyword="state.keyword.value"
      :candidates="state.candidates.value"
      :picked-ids="state.pickedIdSet.value"
      :searching="state.searching.value"
      :error="state.searchError.value"
      :full="state.isFull.value"
      @close="state.closePicker"
      @update:keyword="state.keyword.value = $event"
      @search="state.searchCandidates"
      @select="onSelectCandidate"
    />

    <ModalDialog
      :open="pendingNavigation !== null"
      :title="t(`${NS}.discardDialog.title`)"
      @close="pendingNavigation = null"
    >
      <p class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
        {{ t(`${NS}.discardDialog.message`) }}
      </p>
      <template #actions>
        <md-text-button type="button" @click="pendingNavigation = null">
          {{ t('admin.common.cancel') }}
        </md-text-button>
        <md-filled-button type="button" data-testid="hero-picks-confirm-discard" @click="confirmDiscardAndProceed">
          {{ t(`${NS}.discardDialog.confirm`) }}
        </md-filled-button>
      </template>
    </ModalDialog>

    <UnsavedChangesGuard :dirty="state.dirty.value" />
  </section>
</template>
