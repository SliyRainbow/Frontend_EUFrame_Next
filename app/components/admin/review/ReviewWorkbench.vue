<script setup lang="ts">
/**
 * 稿件审核工作台：直接平铺于管理后台画布，去除外层套壳边框。
 * 预览态与修订态共享一致的「顶部工具栏卡片 + 左右双栏区块 + 底部吸底决策条」空间骨架。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import AdminStatusBadge, { type AdminStatusTone } from '../AdminStatusBadge.vue'
import ReviewArticlePreview from './ReviewArticlePreview.vue'
import ReviewInspector from './ReviewInspector.vue'
import ReviewModeratorEditor from './ReviewModeratorEditor.vue'
import ReviewRevisionChanges from './ReviewRevisionChanges.vue'
import {
  canReviseAsModerator,
  canTakeDown,
  reviewedArticle,
  type ContentReviewDetail,
  type ModerationAction
} from '../../../features/content/model/content-review'
import type { ModeratorRevisionPayload } from '../../../features/content/api/content-review'

const props = withDefaults(defineProps<{
  detail: ContentReviewDetail
  busy?: boolean
  /** 从待审队列进入时剩余待审篇数（含当前稿件） */
  queueRemaining?: number | null
}>(), { busy: false, queueRemaining: null })

const emit = defineEmits<{
  close: []
  approve: [note?: string]
  moderate: [action: ModerationAction, note?: string, flaggedChapters?: string[]]
  revise: [payload: ModeratorRevisionPayload]
}>()

const WORKBENCH = 'admin.content.review.workbench'
const { t } = useI18n()
const editing = ref(false)
const note = ref('')
const flaggedChapters = ref<string[]>([])
/** 修订稿待审时当前对照查看的版本 */
const showing = ref<'proposed' | 'current'>('proposed')
/** 多集视频当前选中的分集下标 */
const activeEpisode = ref(0)

const comparing = computed(() => props.detail.pending === 'REVISION' && props.detail.proposed !== null)
const shownArticle = computed(() => comparing.value && showing.value === 'current' ? props.detail.current : reviewedArticle(props.detail))
/** 版本或对照分支切换时重建预览实例，避免章节级缓存串用 */
const previewKey = computed(() => `${props.detail.id}:${props.detail.version}:${comparing.value ? showing.value : 'current'}`)
const pendingLabel = computed(() => props.detail.pending ? t(`${WORKBENCH}.pending.${props.detail.pending}`) : t(`${WORKBENCH}.pending.none`))
const pendingTone = computed<AdminStatusTone>(() => {
  if (props.detail.pending === 'REVISION') return 'info'
  if (props.detail.pending === 'SUBMISSION') return 'warning'
  return 'neutral'
})
const statusTone = computed<AdminStatusTone>(() => {
  if (props.detail.status === 'PUBLISHED') return 'success'
  if (props.detail.status === 'REJECTED') return 'danger'
  if (props.detail.status === 'IN_REVIEW') return 'warning'
  return 'neutral'
})
const noteValue = computed(() => note.value.trim() || undefined)

watch(previewKey, () => {
  activeEpisode.value = 0
  flaggedChapters.value = []
})

watch(() => [props.detail.id, props.detail.version], () => {
  editing.value = false
  note.value = ''
  showing.value = 'proposed'
  flaggedChapters.value = []
})

function onVersionTab(event: Event) {
  const index = (event.target as EventTarget & { activeTabIndex?: number }).activeTabIndex ?? 0
  showing.value = index === 0 ? 'proposed' : 'current'
}

function onReject() {
  if (flaggedChapters.value.length) {
    emit('moderate', 'reject', noteValue.value, [...flaggedChapters.value])
    return
  }
  emit('moderate', 'reject', noteValue.value)
}
</script>

<!-- Material Web components use native named slots; Vue's deprecated slot-attribute rule only targets Vue components. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div class="review-workbench" data-testid="review-workbench" :aria-label="t(`${WORKBENCH}.rootLabel`)">
    <header class="review-toolbar">
      <div class="review-toolbar__leading">
        <md-icon-button data-testid="review-back" :aria-label="t(`${WORKBENCH}.back`)" @click="emit('close')">
          <UIcon name="i-lucide-arrow-left" class="size-5" />
        </md-icon-button>
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <span class="font-semibold text-[var(--md-sys-color-primary)]">{{ t(`${WORKBENCH}.eyebrow`) }}</span>
            <span class="font-mono">#{{ detail.id }}</span>
            <span v-if="queueRemaining" class="rounded-full bg-[var(--md-custom-color-warning-container)] px-2 py-0.5 text-[11px] font-semibold text-[var(--md-custom-color-on-warning-container)]">
              {{ t(`${WORKBENCH}.queueRemaining`, { count: queueRemaining }) }}
            </span>
          </div>
          <h2 class="review-toolbar__title">{{ editing ? `${t(`${WORKBENCH}.editTitle`)} · ${reviewedArticle(detail).title}` : reviewedArticle(detail).title }}</h2>
        </div>
      </div>

      <div class="review-toolbar__actions">
        <div class="review-toolbar__badges">
          <AdminStatusBadge size="sm" :tone="pendingTone" :label="pendingLabel" data-testid="review-pending" />
          <AdminStatusBadge size="sm" :tone="statusTone" :label="t(`creator.status.${detail.status}`)" />
          <span class="rounded-full bg-[var(--md-sys-color-surface-container)] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${WORKBENCH}.version`, { version: detail.version }) }}
          </span>
        </div>

        <div v-if="!editing" class="review-toolbar__buttons">
          <md-filled-tonal-button v-if="canReviseAsModerator(detail)" data-testid="review-start-editing" :disabled="busy" @click="editing = true">
            <UIcon slot="icon" name="i-lucide-pencil" />{{ t(`${WORKBENCH}.startEditing`) }}
          </md-filled-tonal-button>
          <md-outlined-button v-if="canTakeDown(detail)" data-testid="review-take-down" :disabled="busy" @click="emit('moderate', 'takeDown', noteValue)">
            <UIcon slot="icon" name="i-lucide-archive-restore" />{{ t(`${WORKBENCH}.takeDown`) }}
          </md-outlined-button>
          <md-text-button data-testid="review-delete" class="danger-text" :disabled="busy" @click="emit('moderate', 'delete', noteValue)">
            <UIcon slot="icon" name="i-lucide-trash-2" />{{ t(`${WORKBENCH}.delete`) }}
          </md-text-button>
        </div>
      </div>
    </header>

    <ReviewModeratorEditor v-if="editing" :detail="detail" :busy="busy" @cancel="editing = false" @save="emit('revise', $event)" />

    <div v-else class="review-layout">
      <main class="review-document">
        <div v-if="comparing && detail.proposed" class="review-compare">
          <ReviewRevisionChanges :current="detail.current" :proposed="detail.proposed" />
          <div class="overflow-hidden rounded-2xl border border-[var(--md-sys-color-outline-variant)]/70 bg-[var(--md-sys-color-surface-container-lowest)] px-2">
            <md-tabs :active-tab-index="showing === 'proposed' ? 0 : 1" :aria-label="t(`${WORKBENCH}.versions.label`)" @change="onVersionTab">
              <md-secondary-tab data-testid="review-version-proposed">{{ t(`${WORKBENCH}.versions.proposed`) }}</md-secondary-tab>
              <md-secondary-tab data-testid="review-version-current">{{ t(`${WORKBENCH}.versions.current`) }}</md-secondary-tab>
            </md-tabs>
          </div>
        </div>
        <div v-else-if="detail.pending === 'SUBMISSION' && detail.rejectionReason" class="review-notice">
          <UIcon name="i-lucide-history" class="mt-0.5 size-4 shrink-0" />
          <span>{{ t(`${WORKBENCH}.lastRejection`, { reason: detail.rejectionReason }) }}</span>
        </div>
        <ReviewArticlePreview
          :key="previewKey" v-model:episode="activeEpisode" :article="shownArticle"
          :baseline="comparing && showing === 'proposed' ? detail.current : null"
          @flag-chapters="flaggedChapters = $event"
        />
      </main>

      <ReviewInspector
        v-model:note="note"
        v-model:episode="activeEpisode"
        :detail="detail"
        :article="shownArticle"
        :editing="editing"
      />
    </div>

    <footer v-if="!editing && detail.pending" class="review-action-bar" data-testid="review-decision">
      <div class="flex min-w-0 items-center gap-3">
        <span class="grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
          <UIcon name="i-lucide-shield-check" class="size-4.5" />
        </span>
        <div class="min-w-0">
          <strong class="block text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ t(`${WORKBENCH}.decision.${detail.pending}.heading`) }}</strong>
          <span class="mt-0.5 block text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${WORKBENCH}.decision.${detail.pending}.hint`) }}</span>
        </div>
      </div>
      <div class="review-action-bar__buttons">
        <md-outlined-button
          class="reject-button" data-testid="review-reject" :disabled="busy"
          @click="onReject"
        >
          <UIcon slot="icon" name="i-lucide-circle-x" />{{ t(`${WORKBENCH}.decision.reject`) }}
        </md-outlined-button>
        <md-filled-button data-testid="review-approve" :disabled="busy" @click="emit('approve', noteValue)">
          <UIcon slot="icon" name="i-lucide-circle-check" />{{ t(`${WORKBENCH}.decision.approve`) }}
        </md-filled-button>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.review-workbench {
  display: grid;
  gap: 20px;
  color: var(--md-sys-color-on-surface);
}

.review-toolbar {
  display: flex;
  min-height: 68px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 20px 12px 12px;
  border-radius: var(--md-sys-shape-extra-large, 24px);
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 70%, transparent);
  background: var(--md-sys-color-surface-container-lowest);
}

.review-toolbar__leading {
  display: flex;
  min-width: 0;
  flex: 1 1 auto;
  align-items: center;
  gap: 8px;
}

.review-toolbar__title {
  max-width: 640px;
  overflow: hidden;
  margin: 2px 0 0;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 17px;
  font-weight: 700;
  line-height: 1.35;
}

.review-toolbar__actions {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
}

.review-toolbar__badges {
  display: flex;
  align-items: center;
  gap: 6px;
}

.review-toolbar__buttons {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-left: 12px;
  border-left: 1px solid var(--md-sys-color-outline-variant);
}

.danger-text {
  --md-text-button-label-text-color: var(--md-sys-color-error);
  --md-text-button-icon-color: var(--md-sys-color-error);
  --md-text-button-hover-label-text-color: var(--md-sys-color-error);
}

.review-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 368px;
  gap: 20px;
  align-items: start;
}

.review-document {
  display: grid;
  min-width: 0;
  gap: 16px;
}

.review-compare {
  display: grid;
  gap: 12px;
}

.review-compare md-tabs {
  --md-secondary-tab-container-color: transparent;
}

.review-notice {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 16px;
  border-radius: var(--md-sys-shape-large, 16px);
  border: 1px solid color-mix(in srgb, var(--md-sys-color-tertiary) 24%, transparent);
  color: var(--md-sys-color-on-tertiary-container);
  background: var(--md-sys-color-tertiary-container);
  font-size: 13px;
  line-height: 1.5;
}

.review-action-bar {
  position: sticky;
  bottom: 16px;
  z-index: 10;
  display: flex;
  min-height: 72px;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 12px 24px;
  border-radius: var(--md-sys-shape-extra-large, 24px);
  border: 1px solid var(--md-sys-color-outline-variant);
  background: var(--md-sys-color-surface-container-lowest);
  box-shadow: 0 8px 24px -8px rgba(15, 23, 42, .12);
}

.review-action-bar__buttons {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 10px;
}

.reject-button {
  --md-outlined-button-label-text-color: var(--md-sys-color-error);
  --md-outlined-button-outline-color: var(--md-sys-color-error);
  --md-outlined-button-hover-label-text-color: var(--md-sys-color-error);
  --md-outlined-button-icon-color: var(--md-sys-color-error);
}

@media (max-width: 1120px) {
  .review-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 760px) {
  .review-toolbar {
    align-items: flex-start;
    flex-direction: column;
    padding: 12px 16px;
  }
  .review-toolbar__actions {
    width: 100%;
    justify-content: space-between;
  }
  .review-toolbar__buttons {
    padding-left: 0;
    border-left: 0;
  }
  .review-action-bar {
    align-items: flex-start;
    flex-direction: column;
    padding: 12px 16px;
  }
  .review-action-bar__buttons {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
