<script setup lang="ts">
/**
 * 稿件审核与治理工作台（MDUI 2 无边框色调架构）：
 * - 顶栏极简瘦身：左侧仅保留返回按钮与全宽自适应标题（彻底移除眉标叠层），右侧在 PC 宽屏露出高频动作（修订、下架退回、待审驳回/通过），
 *   高危删除（及移动端次级动作）收纳进右上角 `⋯` 菜单；
 * - 左栏为无干扰媒介与文稿画布，右栏为一体式顶封高密度属性检查卡（`ReviewInspector`）。
 */
import { computed, defineAsyncComponent, ref, useId, watch } from 'vue'
import { useI18n } from '#imports'
import { useReviewInspector } from '../../../composables/admin/useReviewInspector'
import IconButton from '../../ui/IconButton.vue'
import ReviewArticlePreview from './ReviewArticlePreview.vue'
import ReviewInspector from './ReviewInspector.vue'
import ReviewRevisionChanges from './ReviewRevisionChanges.vue'
import ReviewToolbar from './ReviewToolbar.vue'
import {
  canReviseAsModerator,
  canTakeDown,
  reviewedArticle,
  type ContentReviewDetail,
  type ModerationAction
} from '../../../features/content/model/review'
import type { ModeratorRevisionPayload } from '../../../features/content/api/review'
import { useReducedMotion } from '../../../composables/ui/useReducedMotion'
import { useTablist } from '../../../composables/ui/useTablist'
import { UI_TRANSITION_MS } from '../../../utils/uiMotion'

const ReviewModeratorEditor = defineAsyncComponent(() => import('./ReviewModeratorEditor.vue'))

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
const reducedMotion = useReducedMotion()
const anchorId = `review-wb-more-${useId().replaceAll(':', '')}`
const menuOpen = ref(false)
const { compact, inspectorOpen } = useReviewInspector(() => props.detail.id)
const editing = ref(false)
const moderatorEditorRef = ref<InstanceType<typeof ReviewModeratorEditor> | null>(null)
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
const noteValue = computed(() => note.value.trim() || undefined)
const canRevise = computed(() => canReviseAsModerator(props.detail))
const canWithdraw = computed(() => canTakeDown(props.detail))
const displayTitle = computed(() => reviewedArticle(props.detail).title)

watch(previewKey, () => {
  activeEpisode.value = 0
  flaggedChapters.value = []
})

watch(() => [props.detail.id, props.detail.version], () => {
  menuOpen.value = false
  editing.value = false
  note.value = ''
  showing.value = 'proposed'
  flaggedChapters.value = []
})

function runMenuAction(fn: () => void) {
  menuOpen.value = false
  fn()
}

function setShowingVersion(version: 'proposed' | 'current') {
  showing.value = version
}

const VERSION_TABS = ['proposed', 'current'] as const
const {
  tablistRef: versionTablistRef,
  tablistAttrs: versionTablistAttrs,
  tabAttrs: versionTabAttrs,
  panelAttrs: versionPanelAttrs,
  onKeydown: onVersionTabKeydown
} = useTablist<'proposed' | 'current'>({
  keys: VERSION_TABS,
  activeKey: showing,
  onSelect: setShowingVersion,
  isPanelMounted: key => comparing.value && key === showing.value
})

function onReject() {
  if (flaggedChapters.value.length) {
    emit('moderate', 'reject', noteValue.value, [...flaggedChapters.value])
    return
  }
  emit('moderate', 'reject', noteValue.value)
}
</script>

<!-- Material Web components use native named slots; Vue's deprecated slot-attribute rule only targets Vue components. -->
<template>
  <div class="review-workbench" data-testid="review-workbench" :aria-label="t(`${WORKBENCH}.rootLabel`)">
    <ReviewToolbar
      v-slot="{ compactActions }"
      :title="displayTitle"
      :back-label="t(`${WORKBENCH}.back`)"
      title-test-id="review-workbench-title"
      back-test-id="review-back"
      :editing="editing"
      :busy="busy"
      :editor-status="moderatorEditorRef?.status"
      @back="editing ? (editing = false) : emit('close')"
      @focus-note="moderatorEditorRef?.focusNote?.()"
      @save="moderatorEditorRef?.triggerSave?.()"
    >
      <IconButton
        v-if="compact"
        variant="standard"
        icon="i-lucide-panel-right"
        aria-haspopup="dialog"
        data-testid="review-inspector-toggle"
        :label="t(`${WORKBENCH}.inspectorToggle`)"
        :aria-expanded="inspectorOpen"
        @click="inspectorOpen = true"
      />

      <div v-if="canRevise || canWithdraw" class="review-toolbar__desktop-actions">
        <md-filled-tonal-button
          v-if="canRevise"
          data-testid="review-start-editing"
          :disabled="busy || undefined"
          @click="editing = true"
        >
          <UIcon slot="icon" name="i-lucide-pencil" class="size-4" />
          {{ t(`${WORKBENCH}.startEditing`) }}
        </md-filled-tonal-button>

        <md-outlined-button
          v-if="canWithdraw"
          data-testid="review-take-down"
          :disabled="busy || undefined"
          @click="emit('moderate', 'takeDown', noteValue)"
        >
          <UIcon slot="icon" name="i-lucide-archive-restore" class="size-4" />
          {{ t(`${WORKBENCH}.takeDown`) }}
        </md-outlined-button>
      </div>

      <div
        v-if="detail.pending"
        class="review-toolbar__decision"
        :class="{ 'review-toolbar__decision--divided': canRevise || canWithdraw }"
        data-testid="review-decision"
        :title="t(`${WORKBENCH}.decision.${detail.pending}.hint`)"
      >
        <span class="sr-only">
          {{ t(`${WORKBENCH}.decision.${detail.pending}.heading`) }}：{{ t(`${WORKBENCH}.decision.${detail.pending}.hint`) }}
        </span>
        <md-outlined-button
          class="ui-danger-action-outlined w-full"
          data-testid="review-reject"
          :disabled="busy || undefined"
          @click="onReject"
        >
          <UIcon slot="icon" name="i-lucide-circle-x" />{{ t(`${WORKBENCH}.decision.reject`) }}
        </md-outlined-button>
        <md-filled-button
          class="w-full"
          data-testid="review-approve"
          :disabled="busy || undefined"
          @click="emit('approve', noteValue)"
        >
          <UIcon slot="icon" name="i-lucide-circle-check" />{{ t(`${WORKBENCH}.decision.approve`) }}
        </md-filled-button>
      </div>

      <div class="review-toolbar__menu-host">
        <IconButton
          :id="anchorId"
          variant="standard"
          icon="i-lucide-ellipsis"
          data-testid="review-more"
          :label="t(`${WORKBENCH}.moreActions`)"
          :aria-expanded="menuOpen"
          aria-haspopup="menu"
          :disabled="busy"
          @click="menuOpen = !menuOpen"
        />

        <md-menu
          :anchor="anchorId"
          positioning="fixed"
          anchor-corner="end-end"
          menu-corner="start-end"
          :quick="reducedMotion || undefined"
          :open="menuOpen || undefined"
          @closed="menuOpen = false"
        >
          <md-menu-item
            v-if="compactActions && canRevise"
            data-testid="review-menu-edit"
            :disabled="busy || undefined"
            @click="runMenuAction(() => { editing = true })"
          >
            <UIcon slot="start" name="i-lucide-pencil" class="size-4" />
            <div slot="headline">
              {{ t(`${WORKBENCH}.startEditing`) }}
            </div>
          </md-menu-item>

          <md-menu-item
            v-if="compactActions && canWithdraw"
            data-testid="review-menu-take-down"
            :disabled="busy || undefined"
            @click="runMenuAction(() => emit('moderate', 'takeDown', noteValue))"
          >
            <UIcon slot="start" name="i-lucide-archive-restore" class="size-4" />
            <div slot="headline">
              {{ t(`${WORKBENCH}.takeDown`) }}
            </div>
          </md-menu-item>

          <md-divider v-if="compactActions && (canRevise || canWithdraw)" />

          <md-menu-item
            data-testid="review-delete"
            :disabled="busy || undefined"
            @click="runMenuAction(() => emit('moderate', 'delete', noteValue))"
          >
            <UIcon slot="start" name="i-lucide-trash-2" class="size-4 text-[var(--md-sys-color-error)]" />
            <div slot="headline" class="text-[var(--md-sys-color-error)]">
              {{ t(`${WORKBENCH}.delete`) }}
            </div>
          </md-menu-item>
        </md-menu>
      </div>
    </ReviewToolbar>

    <Transition name="ui-pane" mode="out-in" :duration="reducedMotion ? UI_TRANSITION_MS.reduced : UI_TRANSITION_MS.pane">
      <ReviewModeratorEditor
        v-if="editing"
        ref="moderatorEditorRef"
        key="editor"
        :detail="detail"
        :busy="busy"
        @cancel="editing = false"
        @save="emit('revise', $event)"
      />

      <div v-else key="preview" class="review-layout">
        <div class="review-document">
          <div v-if="comparing && detail.proposed" class="review-compare">
            <ReviewRevisionChanges :current="detail.current" :proposed="detail.proposed" />
            <div
              ref="versionTablistRef"
              v-bind="versionTablistAttrs"
              class="review-version-switch"
              :aria-label="t(`${WORKBENCH}.versions.label`)"
              @keydown="onVersionTabKeydown"
            >
              <component
                :is="showing === 'proposed' ? 'md-filled-tonal-button' : 'md-text-button'"
                class="review-version-switch__btn"
                v-bind="versionTabAttrs('proposed')"
                data-testid="review-version-proposed"
                @click="setShowingVersion('proposed')"
              >
                <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- Dynamic Material Web button uses native icon slot. -->
                <UIcon slot="icon" name="i-lucide-sparkles" class="size-3.5" />
                {{ t(`${WORKBENCH}.versions.proposed`) }}
              </component>
              <component
                :is="showing === 'current' ? 'md-filled-tonal-button' : 'md-text-button'"
                class="review-version-switch__btn"
                v-bind="versionTabAttrs('current')"
                data-testid="review-version-current"
                @click="setShowingVersion('current')"
              >
                <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- Dynamic Material Web button uses native icon slot. -->
                <UIcon slot="icon" name="i-lucide-globe" class="size-3.5" />
                {{ t(`${WORKBENCH}.versions.current`) }}
              </component>
            </div>
          </div>
          <div v-else-if="detail.pending === 'SUBMISSION' && detail.rejectionReason" class="review-notice">
            <UIcon name="i-lucide-history" class="mt-0.5 size-4 shrink-0" />
            <span>{{ t(`${WORKBENCH}.lastRejection`, { reason: detail.rejectionReason }) }}</span>
          </div>
          <ReviewArticlePreview
            :key="previewKey"
            v-model:episode="activeEpisode"
            v-bind="comparing && detail.proposed ? versionPanelAttrs() : undefined"
            :article="shownArticle"
            :baseline="comparing && showing === 'proposed' ? detail.current : null"
            @flag-chapters="flaggedChapters = $event"
          />
        </div>

        <ReviewInspector
          v-model:open="inspectorOpen"
          v-model:note="note"
          :embedded="compact"
          :detail="detail"
          :article="shownArticle"
          :baseline="comparing && showing === 'proposed' ? detail.current : null"
          :editing="editing"
          :queue-remaining="queueRemaining"
        />
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.review-workbench {
  display: grid;
  gap: 12px;
  color: var(--md-sys-color-on-surface);
}

.review-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 348px;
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
  gap: 10px;
}

.review-version-switch {
  display: inline-flex;
  flex-wrap: wrap;
  justify-self: start;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 9999px;
  background: var(--md-sys-color-surface-container);
}

.review-version-switch__btn {
  --md-filled-tonal-button-container-height: 34px;
  --md-text-button-container-height: 34px;
  --md-filled-tonal-button-label-text-size: 13px;
  --md-text-button-label-text-size: 13px;
}

.review-notice {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 16px;
  border-radius: var(--md-sys-shape-large, 16px);
  color: var(--md-sys-color-on-tertiary-container);
  background: var(--md-sys-color-tertiary-container);
  font-size: 13px;
  line-height: 1.5;
}

@media (max-width: 1120px) {
  .review-layout {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }
}
</style>
