<script setup lang="ts">
/**
 * 统一精选编排候选检索弹窗：
 * 同时服务于五大内容分区已发布作品与社区讨论已发布主题帖的检索、选入与取消选入。
 */
import { useI18n } from '#imports'
import { nextTick, ref, watch } from 'vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import SearchField from '../../ui/SearchField.vue'
import { safeImageUrl } from '../../../utils/safeUrl'
import { vImageFailure } from '../../../utils/imageFailure'

export interface HeroPickCandidateView {
  id: string
  title: string
  coverUrl: string | null
  metaText: string
  badgeText?: string | null
  replyCount?: number | null
  summary?: string | null
}

const props = defineProps<{
  open: boolean
  title: string
  description: string
  searchPlaceholder: string
  fullHint: string
  emptyText: string
  keyword: string
  candidates: HeroPickCandidateView[]
  pickedIds: ReadonlySet<string>
  searching: boolean
  error: string | null
  full: boolean
}>()

const emit = defineEmits<{
  'close': []
  'update:keyword': [value: string]
  'search': [keyword: string]
  'select': [id: string]
  'deselect': [id: string]
}>()

const { t, n } = useI18n()
const NS = 'admin.heroPicks.picker'
const candidatesList = ref<HTMLElement | null>(null)
const failedCovers = ref<Record<string, boolean>>({})

watch(() => props.open, (isOpen) => {
  if (!isOpen) failedCovers.value = {}
})

function markCoverFailed(src: string) {
  if (src) failedCovers.value = { ...failedCovers.value, [src]: true }
}

function validCover(raw: string | null | undefined): string {
  const url = safeImageUrl(raw)
  return url && !failedCovers.value[url] ? url : ''
}

async function selectCandidate(id: string) {
  emit('select', id)
  await nextTick()
  // 切换为“已选入”按钮后保持焦点在列表容器，方便继续选择或按 Esc 退出。
  candidatesList.value?.focus({ preventScroll: true })
}

async function deselectCandidate(id: string) {
  emit('deselect', id)
  await nextTick()
  candidatesList.value?.focus({ preventScroll: true })
}
</script>

<template>
  <ModalDialog
    :open="props.open"
    :title="props.title"
    icon="i-lucide-gallery-horizontal-end"
    max-width="46rem"
    closable
    :footer="false"
    data-testid="hero-picks-candidate-dialog"
    @close="emit('close')"
  >
    <div class="ui-dialog-form">
      <p class="ui-dialog-lead">
        {{ props.description }}
      </p>

      <div class="flex flex-wrap items-center gap-2.5">
        <SearchField
          :model-value="props.keyword"
          :placeholder="props.searchPlaceholder"
          test-id="hero-picks-candidate-search"
          class="!max-w-none min-w-0 flex-1"
          @update:model-value="emit('update:keyword', $event)"
          @search="emit('search', $event)"
        />
        <button
          type="button"
          :disabled="props.searching"
          data-testid="hero-picks-candidate-search-submit"
          class="ui-dialog-btn ui-dialog-btn--tonal"
          @click="emit('search', props.keyword)"
        >
          {{ t(`${NS}.searchAction`) }}
        </button>
      </div>

      <p v-if="props.full" class="rounded-xl bg-[var(--md-sys-color-secondary-container)] px-3.5 py-2.5 text-xs text-[var(--md-sys-color-on-secondary-container)]">
        {{ props.fullHint }}
      </p>

      <LoadErrorState
        v-if="props.error"
        compact
        :message="props.error"
        :pending="props.searching"
        @retry="emit('search', props.keyword)"
      />
      <div v-else-if="props.searching" class="space-y-2.5">
        <div v-for="placeholder in 4" :key="placeholder" class="ef-shimmer h-20 rounded-2xl" />
      </div>
      <div
        v-else-if="!props.candidates.length"
        data-testid="hero-picks-candidate-empty"
        class="rounded-2xl bg-[var(--md-sys-color-surface-container-low)] px-4 py-10 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]"
      >
        {{ props.emptyText }}
      </div>
      <ul v-else ref="candidatesList" tabindex="-1" class="max-h-[26rem] space-y-2 overflow-y-auto pr-1" data-testid="hero-picks-candidate-list">
        <li
          v-for="item in props.candidates"
          :key="item.id"
          :data-testid="`hero-picks-candidate-row-${item.id}`"
          class="flex items-center gap-3.5 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] p-3 transition-colors hover:bg-[var(--md-sys-color-surface-container)]"
        >
          <div class="h-14 w-24 shrink-0 overflow-hidden rounded-xl bg-[var(--md-sys-color-surface-container)]">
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
              <UIcon name="i-lucide-image-off" class="size-4" />
            </div>
          </div>

          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <p class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                {{ item.title || t('admin.content.untitled') }}
              </p>
              <span class="shrink-0 font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">#{{ item.id }}</span>
            </div>

            <div class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <span
                v-if="item.badgeText"
                class="inline-flex items-center rounded-md bg-[var(--md-sys-color-secondary-container)] px-1.5 py-0.5 text-[11px] leading-none font-medium text-[var(--md-sys-color-on-secondary-container)]"
              >
                {{ item.badgeText }}
              </span>
              <span v-if="item.metaText" class="truncate">{{ item.metaText }}</span>
              <span v-if="(item.replyCount ?? 0) > 0" class="inline-flex items-center gap-1 tabular-nums">
                <UIcon name="i-lucide-message-circle" class="size-3" />
                {{ n(item.replyCount ?? 0) }}
              </span>
            </div>

            <p v-if="item.summary !== undefined && item.summary !== null" class="mt-1 line-clamp-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ item.summary || t('admin.content.noSummary') }}
            </p>
          </div>

          <div class="shrink-0">
            <button
              v-if="props.pickedIds.has(item.id)"
              type="button"
              class="ui-dialog-btn ui-dialog-btn--text min-w-[6.75rem]"
              aria-pressed="true"
              :data-testid="`hero-picks-picked-badge-${item.id}`"
              @click="deselectCandidate(item.id)"
            >
              <UIcon name="i-lucide-check" class="size-4" />
              {{ t(`${NS}.alreadyPicked`) }}
            </button>
            <button
              v-else
              type="button"
              class="ui-dialog-btn ui-dialog-btn--tonal min-w-[6.75rem]"
              :disabled="props.full"
              :data-testid="`hero-picks-select-${item.id}`"
              @click="selectCandidate(item.id)"
            >
              <UIcon name="i-lucide-plus" class="size-4" />
              {{ t(`${NS}.select`) }}
            </button>
          </div>
        </li>
      </ul>
    </div>
  </ModalDialog>
</template>
