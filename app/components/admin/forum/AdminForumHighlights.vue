<script setup lang="ts">
/**
 * 社区首页精选编排面板（后台管理 -> 社区讨论 -> 首页精选）。
 *
 * 与「分区精选」（picks.vue + HeroPickCandidateDialog.vue）对齐：
 * - 不在后台表单顶部堆叠前台轮播「版式预览」，而是在各展示位行内直接呈现封面缩略图、帖子链接与可用状态；
 * - 「选择帖子」弹窗采用标准左对齐候选卡片列表（封面缩略图 + 标题/#ID + 版块/作者/时间/互动数据 + 选入/已选状态），
 *   替代原先用居中胶囊 md-text-button 充当列表项的简陋样式。
 */
import { ref, watch } from 'vue'
import { useI18n } from '#imports'
import AdminStatusBadge from '../AdminStatusBadge.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import SearchField from '../../ui/SearchField.vue'
import UnsavedChangesGuard from '../../ui/UnsavedChangesGuard.vue'
import { useAdminForumHighlights } from '../../../composables/forum/useAdminForumHighlights'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { formatContentDate } from '../../../features/content/presentation/detailPresentation'
import type { AdminForumTopicItem } from '../../../features/forum/api/admin'
import { safeImageUrl } from '../../../utils/safeUrl'
import { vImageFailure } from '../../../utils/imageFailure'

const { t, n } = useI18n()
const { sessionKey } = useAuthSession()
const form = useAdminForumHighlights()
const { slots, pending, saving, error, saved, conflict, dirty, candidates, searching, searchError } = form

const choosing = ref<number | null>(null)
const keyword = ref('')
const reloadConfirmation = ref(false)
const failedCovers = ref<Record<string, boolean>>({})

watch(sessionKey, () => {
  choosing.value = null
  keyword.value = ''
  reloadConfirmation.value = false
  failedCovers.value = {}
}, { flush: 'sync' })

function markCoverFailed(src: string) {
  if (src) failedCovers.value = { ...failedCovers.value, [src]: true }
}

function validCover(raw: string | null | undefined): string {
  const url = safeImageUrl(raw)
  return url && !failedCovers.value[url] ? url : ''
}

function choose(index: number) {
  choosing.value = index
  keyword.value = ''
  void form.search('')
}

function select(topic: AdminForumTopicItem) {
  if (choosing.value === null) return
  form.select(choosing.value, topic)
  choosing.value = null
}

function isTopicPicked(topicId: string): boolean {
  return slots.value.some(slot => slot.topicId === topicId)
}

function unselect(topicId: string) {
  const index = slots.value.findIndex(slot => slot.topicId === topicId)
  if (index !== -1) form.clear(index)
}

function localTime(value: string | null) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

function updateTime(index: number, key: 'startsAt' | 'endsAt', event: Event) {
  const value = valueFromEvent(event)
  slots.value[index]![key] = value ? new Date(value).toISOString() : null
}

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function checkedFromEvent(event: Event): boolean {
  return (event.target as EventTarget & { checked?: boolean }).checked === true
}

function reload() {
  if (dirty.value) reloadConfirmation.value = true
  else void form.load()
}

function confirmReload() {
  reloadConfirmation.value = false
  void form.load()
}
</script>

<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section class="space-y-4 pt-4" data-testid="admin-forum-highlights">
    <div class="flex items-center gap-2.5 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] px-4 py-3 text-xs text-[var(--md-sys-color-on-surface-variant)]">
      <UIcon name="i-lucide-sparkles" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
      <p class="min-w-0 flex-1 leading-relaxed">
        {{ t('forum.highlight.managementHint') }}
      </p>
    </div>

    <LoadErrorState v-if="!slots.length && error" :message="error" :pending="pending" @retry="form.load()" />
    <div v-else-if="!slots.length && pending" class="space-y-3">
      <div v-for="placeholder in 3" :key="placeholder" class="ef-shimmer h-36 rounded-2xl" />
    </div>

    <template v-else-if="slots.length">
      <form class="space-y-3.5" @submit.prevent="form.save()">
        <fieldset :disabled="saving || pending" class="space-y-3.5">
          <article
            v-for="(slot, index) in slots"
            :key="slot.position"
            class="space-y-3.5 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] p-4 sm:p-5"
            :data-testid="`highlight-slot-${slot.position}`"
          >
            <div class="flex flex-wrap items-center gap-2">
              <AdminStatusBadge
                size="sm"
                :tone="slot.topicId && slot.enabled ? 'info' : 'neutral'"
                :label="t('forum.highlight.slot', { number: slot.position })"
              />
              <AdminStatusBadge
                v-if="slot.topicId && !slot.available"
                size="sm"
                tone="danger"
                :label="t('forum.highlight.unavailableBadge')"
              />
              <div class="ml-auto flex items-center gap-1">
                <md-icon-button
                  type="button"
                  :disabled="index === 0 || saving || pending"
                  :aria-label="t('forum.highlight.moveUp')"
                  data-testid="highlight-move-up"
                  @click="form.move(index, -1)"
                >
                  <UIcon name="i-lucide-arrow-up" class="size-4" />
                </md-icon-button>
                <md-icon-button
                  type="button"
                  :disabled="index === slots.length - 1 || saving || pending"
                  :aria-label="t('forum.highlight.moveDown')"
                  data-testid="highlight-move-down"
                  @click="form.move(index, 1)"
                >
                  <UIcon name="i-lucide-arrow-down" class="size-4" />
                </md-icon-button>
                <label class="ml-1.5 flex items-center gap-2 text-sm text-[var(--md-sys-color-on-surface)]">
                  <md-checkbox
                    :checked="slot.enabled"
                    :disabled="!slot.topicId || saving || pending"
                    :aria-label="t('forum.highlight.enabled')"
                    data-testid="highlight-enabled"
                    @change="slot.enabled = checkedFromEvent($event)"
                  />
                  {{ t('forum.highlight.enabled') }}
                </label>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-3.5">
              <div
                v-if="slot.topicId"
                class="h-14 w-24 shrink-0 overflow-hidden rounded-xl bg-[var(--md-sys-color-surface-container)]"
              >
                <img
                  v-if="validCover(slot.coverImage)"
                  :key="validCover(slot.coverImage)"
                  v-image-failure="markCoverFailed"
                  :src="validCover(slot.coverImage)"
                  alt=""
                  loading="lazy"
                  decoding="async"
                  class="size-full object-cover"
                >
                <div v-else class="grid size-full place-items-center text-[var(--md-sys-color-outline)]">
                  <UIcon name="i-lucide-image-off" class="size-4" />
                </div>
              </div>

              <div class="min-w-0 flex-1">
                <template v-if="slot.topicId">
                  <div class="flex flex-wrap items-center gap-2">
                    <NuxtLink
                      :to="`/community/topic/${encodeURIComponent(slot.topicId)}`"
                      target="_blank"
                      class="group inline-flex min-w-0 items-center gap-1.5 text-sm font-semibold text-[var(--md-sys-color-on-surface)] hover:text-[var(--md-sys-color-primary)]"
                    >
                      <span class="truncate">{{ slot.title || `#${slot.topicId}` }}</span>
                      <UIcon name="i-lucide-arrow-up-right" class="size-3.5 shrink-0 opacity-60 transition-opacity group-hover:opacity-100" />
                    </NuxtLink>
                    <span class="font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">#{{ slot.topicId }}</span>
                  </div>
                </template>
                <p v-else class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('forum.highlight.emptySlot') }}
                </p>
              </div>

              <div class="flex shrink-0 items-center gap-1.5">
                <md-outlined-button
                  type="button"
                  :disabled="saving || pending"
                  data-testid="highlight-choose"
                  @click="choose(index)"
                >
                  {{ t(slot.topicId ? 'forum.highlight.changeTopic' : 'forum.highlight.choose') }}
                </md-outlined-button>
                <md-text-button
                  v-if="slot.topicId"
                  type="button"
                  :disabled="saving || pending"
                  data-testid="highlight-clear"
                  @click="form.clear(index)"
                >
                  {{ t('forum.highlight.clear') }}
                </md-text-button>
              </div>
            </div>

            <p
              v-if="slot.topicId && !slot.available"
              class="rounded-xl bg-[var(--md-sys-color-error-container)]/45 px-3 py-2 text-xs text-[var(--md-sys-color-on-error-container)]"
            >
              {{ t('forum.highlight.unavailableNotice') }}
            </p>

            <template v-if="slot.topicId">
              <md-outlined-text-field
                :value="slot.recommendation"
                :label="t('forum.highlight.recommendation')"
                class="w-full"
                :disabled="saving || pending"
                maxlength="160"
                data-testid="highlight-recommendation"
                @input="slot.recommendation = valueFromEvent($event)"
              />
              <div class="grid gap-3 sm:grid-cols-2">
                <md-outlined-text-field
                  type="datetime-local"
                  :label="t('forum.highlight.startsAt')"
                  :supporting-text="t('forum.highlight.startsAtHint')"
                  :value="localTime(slot.startsAt)"
                  class="min-w-0 w-full"
                  :disabled="saving || pending"
                  data-testid="highlight-starts"
                  @input="updateTime(index, 'startsAt', $event)"
                />
                <md-outlined-text-field
                  type="datetime-local"
                  :label="t('forum.highlight.endsAt')"
                  :supporting-text="t('forum.highlight.endsAtHint')"
                  :value="localTime(slot.endsAt)"
                  class="min-w-0 w-full"
                  :disabled="saving || pending"
                  data-testid="highlight-ends"
                  @input="updateTime(index, 'endsAt', $event)"
                />
              </div>
            </template>
          </article>
        </fieldset>

        <p v-if="error" role="alert" class="text-sm text-[var(--md-sys-color-error)]">
          {{ error }}
        </p>
        <p v-if="saved && !dirty" role="status" class="text-sm text-[var(--md-sys-color-primary)]">
          {{ t('forum.highlight.saved') }}
        </p>

        <div class="flex justify-end gap-2">
          <md-text-button type="button" :disabled="saving || pending" data-testid="highlights-reload" @click="reload">
            {{ t('forum.highlight.reload') }}
          </md-text-button>
          <md-filled-button
            type="button"
            :disabled="saving || pending || !dirty || conflict"
            data-testid="highlights-save"
            @click="form.save()"
          >
            {{ t(saving ? 'forum.highlight.saving' : 'forum.highlight.save') }}
          </md-filled-button>
        </div>
      </form>
    </template>

    <ModalDialog
      :open="choosing !== null"
      :title="t('forum.highlight.choose')"
      icon="i-lucide-panels-top-left"
      max-width="46rem"
      closable
      :footer="false"
      data-testid="highlight-candidate-dialog"
      @close="choosing = null"
    >
      <div class="ui-dialog-form">
        <p class="ui-dialog-lead">
          {{ t('forum.highlight.pickerHint') }}
        </p>

        <form class="flex flex-wrap items-center gap-2.5" @submit.prevent="form.search(keyword)">
          <SearchField
            :model-value="keyword"
            :placeholder="t('forum.highlight.searchPlaceholder')"
            :aria-label="t('forum.highlight.search')"
            test-id="highlight-search"
            class="!max-w-none min-w-0 flex-1"
            @update:model-value="keyword = $event"
            @search="form.search($event)"
          />
          <button type="submit" :disabled="searching" data-testid="highlight-search-submit" class="ui-dialog-btn ui-dialog-btn--tonal">
            {{ t('forum.highlight.searchAction') }}
          </button>
        </form>

        <LoadErrorState v-if="searchError" compact :message="searchError" :pending="searching" @retry="form.search(keyword)" />
        <div v-else-if="searching" class="space-y-2.5">
          <div v-for="placeholder in 4" :key="placeholder" class="ef-shimmer h-20 rounded-2xl" />
        </div>
        <div
          v-else-if="!candidates.length"
          data-testid="highlight-candidate-empty"
          class="rounded-2xl border border-dashed border-[var(--md-sys-color-outline-variant)] px-4 py-10 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ t('forum.highlight.noResults') }}
        </div>
        <ul v-else class="max-h-[26rem] space-y-2 overflow-y-auto pr-1" data-testid="highlight-candidate-list">
          <li
            v-for="topic in candidates"
            :key="topic.id"
            :data-testid="`highlight-candidate-row-${topic.id}`"
            class="flex items-center gap-3.5 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] p-3 transition-colors hover:bg-[var(--md-sys-color-surface-container)]"
          >
            <div class="h-14 w-24 shrink-0 overflow-hidden rounded-xl bg-[var(--md-sys-color-surface-container)]">
              <img
                v-if="validCover(topic.coverImage)"
                :key="validCover(topic.coverImage)"
                v-image-failure="markCoverFailed"
                :src="validCover(topic.coverImage)"
                alt=""
                loading="lazy"
                decoding="async"
                class="size-full object-cover"
              >
              <div v-else class="grid size-full place-items-center text-[var(--md-sys-color-outline)]">
                <UIcon name="i-lucide-image-off" class="size-4" />
              </div>
            </div>

            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <p class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                  {{ topic.title }}
                </p>
                <span class="shrink-0 font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">#{{ topic.id }}</span>
              </div>

              <div class="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                <span
                  v-if="topic.boardName"
                  class="inline-flex items-center rounded-md bg-[var(--md-sys-color-secondary-container)]/75 px-1.5 py-0.5 text-[11px] leading-none font-medium text-[var(--md-sys-color-on-secondary-container)]"
                >
                  {{ topic.boardName }}
                </span>
                <span v-if="topic.authorName" class="truncate">{{ topic.authorName }}</span>
                <span v-if="topic.createdAt" class="tabular-nums">{{ formatContentDate(topic.createdAt) }}</span>
                <span v-if="(topic.replyCount ?? 0) > 0" class="inline-flex items-center gap-1 tabular-nums">
                  <UIcon name="i-lucide-message-circle" class="size-3" />
                  {{ n(topic.replyCount) }}
                </span>
              </div>
            </div>

            <div class="shrink-0">
              <button
                v-if="isTopicPicked(topic.id)"
                type="button"
                class="ui-dialog-btn ui-dialog-btn--text min-w-[6.75rem]"
                aria-pressed="true"
                :data-testid="`highlight-picked-${topic.id}`"
                @click="unselect(topic.id)"
              >
                <UIcon name="i-lucide-check" class="size-4" />
                {{ t('forum.highlight.alreadyPicked') }}
              </button>
              <button
                v-else
                type="button"
                class="ui-dialog-btn ui-dialog-btn--tonal min-w-[6.75rem]"
                :data-testid="`highlight-candidate-${topic.id}`"
                @click="select(topic)"
              >
                <UIcon name="i-lucide-plus" class="size-4" />
                {{ t('forum.highlight.selectAction') }}
              </button>
            </div>
          </li>
        </ul>
      </div>
    </ModalDialog>

    <ModalDialog :open="reloadConfirmation" icon="i-lucide-rotate-ccw" :title="t('forum.highlight.reload')" @close="reloadConfirmation = false">
      <p class="ui-dialog-lead">
        {{ t('forum.highlight.reloadConfirm') }}
      </p>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="reloadConfirmation = false">
          {{ t('common.cancel') }}
        </button>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--danger" @click="confirmReload">
          {{ t('forum.highlight.reload') }}
        </button>
      </template>
    </ModalDialog>

    <UnsavedChangesGuard :dirty="dirty" />
  </section>
</template>
