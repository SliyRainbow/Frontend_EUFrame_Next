<script setup lang="ts">
/**
 * 分区精选候选作品检索弹窗：按当前激活的内容分区检索已发布作品并加入 Hero 编排列表。
 */
import { useI18n } from '#imports'
import { nextTick, ref } from 'vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import SearchField from '../../ui/SearchField.vue'
import AdminStatusBadge from '../AdminStatusBadge.vue'
import { MAX_CHANNEL_HERO_PICKS } from '../../../features/content/api/channel-hero-picks'
import type { ContentType } from '../../../features/content/api/content-taxonomy'
import type { AdminContentItem } from '../../../features/content/model/content-review'

const props = defineProps<{
  open: boolean
  channel: ContentType
  keyword: string
  candidates: AdminContentItem[]
  pickedIds: ReadonlySet<string>
  searching: boolean
  error: string | null
  full: boolean
}>()

const emit = defineEmits<{
  close: []
  'update:keyword': [value: string]
  search: [keyword: string]
  select: [item: AdminContentItem]
}>()

const { t } = useI18n()
const NS = 'admin.heroPicks.picker'
const candidatesList = ref<HTMLElement | null>(null)

async function selectCandidate(work: AdminContentItem) {
  emit('select', work)
  await nextTick()
  // 添加按钮会被已选标记替换，将焦点留在候选列表，方便继续选择或按 Esc 退出。
  candidatesList.value?.focus({ preventScroll: true })
}
</script>

<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <ModalDialog
    :open="props.open"
    :title="t(`${NS}.title`, { channel: t(`creator.types.${props.channel}.label`) })"
    icon="i-lucide-award"
    max-width="46rem"
    closable
    :footer="false"
    data-testid="hero-picks-candidate-dialog"
    @close="emit('close')"
  >
    <div class="space-y-4">
      <p class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t(`${NS}.description`, { max: MAX_CHANNEL_HERO_PICKS }) }}
      </p>

      <div class="flex flex-wrap items-center gap-2.5">
        <SearchField
          :model-value="props.keyword"
          :placeholder="t(`${NS}.searchPlaceholder`)"
          :clear-label="t('admin.common.clearSearch')"
          test-id="hero-picks-candidate-search"
          class="min-w-0 flex-1"
          @update:model-value="emit('update:keyword', $event)"
          @submit="emit('search', $event)"
          @clear="emit('search', '')"
        />
        <md-filled-tonal-button
          type="button"
          :disabled="props.searching"
          data-testid="hero-picks-candidate-search-submit"
          @click="emit('search', props.keyword)"
        >
          {{ t(`${NS}.searchAction`) }}
        </md-filled-tonal-button>
      </div>

      <p v-if="props.full" class="rounded-xl bg-[var(--md-sys-color-secondary-container)]/60 px-3.5 py-2.5 text-xs text-[var(--md-sys-color-on-secondary-container)]">
        {{ t(`${NS}.fullHint`, { max: MAX_CHANNEL_HERO_PICKS }) }}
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
        class="rounded-2xl border border-dashed border-[var(--md-sys-color-outline-variant)] px-4 py-10 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]"
      >
        {{ t(`${NS}.empty`) }}
      </div>
      <ul v-else ref="candidatesList" tabindex="-1" class="max-h-[26rem] space-y-2 overflow-y-auto pr-1" data-testid="hero-picks-candidate-list">
        <li
          v-for="work in props.candidates"
          :key="work.id"
          :data-testid="`hero-picks-candidate-row-${work.id}`"
          class="flex items-center gap-3.5 rounded-2xl border border-[var(--md-sys-color-outline-variant)]/55 bg-[var(--md-sys-color-surface-container-low)] p-3 transition-colors hover:border-[var(--md-sys-color-outline)]/60"
        >
          <div class="h-14 w-24 shrink-0 overflow-hidden rounded-xl border border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface-container)]">
            <img v-if="work.coverUrl" :src="work.coverUrl" alt="" loading="lazy" decoding="async" class="size-full object-cover">
            <div v-else class="grid size-full place-items-center text-[var(--md-sys-color-outline)]">
              <UIcon name="i-lucide-image-off" class="size-4" />
            </div>
          </div>

          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <p class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                {{ work.title || t('admin.content.untitled') }}
              </p>
              <span class="shrink-0 font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">#{{ work.id }}</span>
            </div>
            <p class="mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ work.authorNickname || work.authorUsername }} · {{ '@' + work.authorUsername }}
            </p>
            <p class="mt-1 line-clamp-1 text-xs text-[var(--md-sys-color-on-surface-variant)]/85">
              {{ work.summary || t('admin.content.noSummary') }}
            </p>
          </div>

          <div class="shrink-0">
            <AdminStatusBadge
              v-if="props.pickedIds.has(work.id)"
              size="sm"
              tone="info"
              :label="t(`${NS}.alreadyPicked`)"
              :data-testid="`hero-picks-picked-badge-${work.id}`"
            />
            <md-filled-tonal-button
              v-else
              type="button"
              :disabled="props.full"
              :data-testid="`hero-picks-select-${work.id}`"
              @click="selectCandidate(work)"
            >
              <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
              {{ t(`${NS}.select`) }}
            </md-filled-tonal-button>
          </div>
        </li>
      </ul>
    </div>
  </ModalDialog>
</template>
