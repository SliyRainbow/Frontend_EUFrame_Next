<script setup lang="ts">
/**
 * 审核台：左边按读者将来看到的样子放作品本身（播放器或封面、主体内容、正文），右边是作品信息、分集、
 * 作者、检查结果与审核历史，底部是审核结论。
 *
 * 送审的是修订稿时，先列出它相对线上版本改了什么，可以在修订稿与线上版本之间切换对照；
 * 通过即替换线上内容，驳回则线上版本照旧。没有待审内容的作品（已发布、已驳回）也能在这里下架退回或删除。
 * 动作本身（弹原因、调接口、打开下一篇）由页面处理，这里只发出意图。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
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
  /** 从待审队列打开时，队列里还有几篇（含这一篇） */
  queueRemaining?: number | null
}>(), { busy: false, queueRemaining: null })

const emit = defineEmits<{
  close: []
  approve: [note?: string]
  moderate: [action: ModerationAction, note?: string]
  revise: [payload: ModeratorRevisionPayload]
}>()

const WORKBENCH = 'admin.content.review.workbench'
const { t } = useI18n()
const editing = ref(false)
const note = ref('')
/** 修订稿送审时对照的是哪一个版本 */
const showing = ref<'proposed' | 'current'>('proposed')
/** 视频放哪一集：分集列表在右栏，播放器在左栏 */
const activeEpisode = ref(0)

const comparing = computed(() => props.detail.pending === 'REVISION' && props.detail.proposed !== null)
const shownArticle = computed(() => comparing.value && showing.value === 'current' ? props.detail.current : reviewedArticle(props.detail))
/** 版本变了（审核员修订过、修订稿通过了）就换一个预览实例：按章缓存的正文不能沿用 */
const previewKey = computed(() => `${props.detail.id}:${props.detail.version}:${comparing.value ? showing.value : 'current'}`)
const pendingLabel = computed(() => props.detail.pending ? t(`${WORKBENCH}.pending.${props.detail.pending}`) : t(`${WORKBENCH}.pending.none`))
const noteValue = computed(() => note.value.trim() || undefined)

// 换了版本（或切到另一个对照版本）就从第一集放起
watch(previewKey, () => { activeEpisode.value = 0 })

watch(() => [props.detail.id, props.detail.version], () => {
  editing.value = false
  note.value = ''
  showing.value = 'proposed'
})

function onVersionTab(event: Event) {
  const index = (event.target as EventTarget & { activeTabIndex?: number }).activeTabIndex ?? 0
  showing.value = index === 0 ? 'proposed' : 'current'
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
          <p class="review-eyebrow">
            {{ t(`${WORKBENCH}.eyebrow`) }} / #{{ detail.id }}
            <template v-if="queueRemaining"> · {{ t(`${WORKBENCH}.queueRemaining`, { count: queueRemaining }) }}</template>
          </p>
          <h2>{{ editing ? t(`${WORKBENCH}.editTitle`) : reviewedArticle(detail).title }}</h2>
        </div>
      </div>
      <div class="review-toolbar__actions">
        <div class="review-toolbar__meta">
          <span :class="['review-state', detail.pending ? 'review-state--pending' : '']" data-testid="review-pending">{{ pendingLabel }}</span>
          <span>{{ t(`creator.status.${detail.status}`) }}</span>
          <span>{{ t(`${WORKBENCH}.version`, { version: detail.version }) }}</span>
        </div>
        <template v-if="!editing">
          <md-text-button v-if="canReviseAsModerator(detail)" data-testid="review-start-editing" :disabled="busy" @click="editing = true">
            <UIcon slot="icon" name="i-lucide-pencil" />{{ t(`${WORKBENCH}.startEditing`) }}
          </md-text-button>
          <md-text-button v-if="canTakeDown(detail)" data-testid="review-take-down" :disabled="busy" @click="emit('moderate', 'takeDown', noteValue)">
            <UIcon slot="icon" name="i-lucide-archive-restore" />{{ t(`${WORKBENCH}.takeDown`) }}
          </md-text-button>
          <md-text-button data-testid="review-delete" class="danger-text" :disabled="busy" @click="emit('moderate', 'delete', noteValue)">
            <UIcon slot="icon" name="i-lucide-trash-2" />{{ t(`${WORKBENCH}.delete`) }}
          </md-text-button>
        </template>
      </div>
    </header>

    <md-divider />

    <div class="review-layout">
      <main :class="['review-document', { 'review-document--editing': editing }]">
        <ReviewModeratorEditor v-if="editing" :detail="detail" :busy="busy" @cancel="editing = false" @save="emit('revise', $event)" />
        <template v-else>
          <div v-if="comparing && detail.proposed" class="review-compare">
            <ReviewRevisionChanges :current="detail.current" :proposed="detail.proposed" />
            <md-tabs :active-tab-index="showing === 'proposed' ? 0 : 1" :aria-label="t(`${WORKBENCH}.versions.label`)" @change="onVersionTab">
              <md-secondary-tab data-testid="review-version-proposed">{{ t(`${WORKBENCH}.versions.proposed`) }}</md-secondary-tab>
              <md-secondary-tab data-testid="review-version-current">{{ t(`${WORKBENCH}.versions.current`) }}</md-secondary-tab>
            </md-tabs>
          </div>
          <p v-else-if="detail.pending === 'SUBMISSION' && detail.rejectionReason" class="review-notice">
            {{ t(`${WORKBENCH}.lastRejection`, { reason: detail.rejectionReason }) }}
          </p>
          <ReviewArticlePreview
            :key="previewKey" v-model:episode="activeEpisode" :article="shownArticle"
            :baseline="comparing && showing === 'proposed' ? detail.current : null"
          />
        </template>
      </main>
      <ReviewInspector v-model:note="note" v-model:episode="activeEpisode" :detail="detail" :article="shownArticle" :editing="editing" />
    </div>

    <template v-if="!editing && detail.pending">
      <md-divider />
      <footer class="review-action-bar" data-testid="review-decision">
        <p>
          <strong>{{ t(`${WORKBENCH}.decision.${detail.pending}.heading`) }}</strong>
          <span>{{ t(`${WORKBENCH}.decision.${detail.pending}.hint`) }}</span>
        </p>
        <div>
          <md-outlined-button class="reject-button" data-testid="review-reject" :disabled="busy" @click="emit('moderate', 'reject', noteValue)">
            <UIcon slot="icon" name="i-lucide-circle-x" />{{ t(`${WORKBENCH}.decision.reject`) }}
          </md-outlined-button>
          <md-filled-button data-testid="review-approve" :disabled="busy" @click="emit('approve', noteValue)">
            <UIcon slot="icon" name="i-lucide-circle-check" />{{ t(`${WORKBENCH}.decision.approve`) }}
          </md-filled-button>
        </div>
      </footer>
    </template>
  </div>
</template>

<style scoped>
.review-workbench { display:flex; height:100%; max-height:100%; flex-direction:column; overflow:hidden; color:var(--md-sys-color-on-surface); background:var(--md-sys-color-surface); }
.review-toolbar { display:flex; min-height:64px; align-items:center; justify-content:space-between; gap:20px; padding:6px 14px; }
.review-toolbar__leading,.review-toolbar__actions { display:flex; min-width:0; align-items:center; gap:8px; }
.review-toolbar h2 { max-width:640px; overflow:hidden; margin:2px 0 0; text-overflow:ellipsis; white-space:nowrap; font-size:18px; font-weight:600; }
.review-toolbar__meta { display:flex; align-items:center; gap:8px; margin-right:4px; color:var(--md-sys-color-on-surface-variant); font-size:12px; white-space:nowrap; }
.review-toolbar__meta span + span { padding-left:10px; border-left:1px solid var(--md-sys-color-outline-variant); }
.review-state { display:inline-flex; align-items:center; gap:6px; font-weight:600; }
.review-state--pending::before { width:7px; height:7px; border-radius:50%; background:#e18c00; content:''; }
.review-eyebrow { margin:0; color:var(--md-sys-color-primary); font-size:11px; font-weight:700; letter-spacing:.08em; }
.danger-text { --md-text-button-label-text-color:var(--md-sys-color-error); --md-text-button-icon-color:var(--md-sys-color-error); --md-text-button-hover-label-text-color:var(--md-sys-color-error); }
.review-layout { display:grid; min-height:0; flex:1; grid-template-columns:minmax(0,1fr) 360px; overflow:auto; background:var(--md-sys-color-surface-container-low); }
.review-document { min-width:0; }
/* 预览时播放器直接放在底色上，白底只给内容卡片；修订表单没有自己的卡片，整栏给白底 */
.review-document--editing { background:var(--md-sys-color-surface-container-lowest); }
.review-layout > .review-inspector { border-left:1px solid var(--md-sys-color-outline-variant); }
.review-compare { display:grid; gap:12px; padding:24px 32px 0; }
/* 标签条自带 surface 底色，放在左栏的底色上会成一条白带 */
.review-compare md-tabs { --md-secondary-tab-container-color:transparent; }
.review-notice { margin:24px 32px 0; padding:12px 16px; border-radius:var(--md-sys-shape-medium,12px); color:var(--md-sys-color-on-tertiary-container); background:var(--md-sys-color-tertiary-container); font-size:13px; }
.review-action-bar { display:flex; min-height:76px; align-items:center; justify-content:space-between; gap:20px; padding:10px 20px 10px 28px; }
.review-action-bar p strong,.review-action-bar p span { display:block; }
.review-action-bar p span { margin-top:3px; color:var(--md-sys-color-on-surface-variant); font-size:12px; }
.review-action-bar > div { display:flex; gap:10px; }
.reject-button { --md-outlined-button-label-text-color:var(--md-sys-color-error); --md-outlined-button-outline-color:var(--md-sys-color-error); --md-outlined-button-hover-label-text-color:var(--md-sys-color-error); --md-outlined-button-icon-color:var(--md-sys-color-error); }
@media (max-width:1100px) { .review-layout { display:block; } .review-layout > .review-inspector { border-top:1px solid var(--md-sys-color-outline-variant); border-left:0; } }
@media (max-width:700px) {
  .review-toolbar { align-items:flex-start; flex-direction:column; }
  .review-toolbar__meta { display:none; }
  .review-compare { padding:18px 18px 0; }
  .review-notice { margin:18px 18px 0; }
  .review-action-bar { align-items:flex-start; flex-direction:column; padding:12px 16px; }
  .review-action-bar > div { width:100%; justify-content:flex-end; }
}
</style>
