<script setup lang="ts">
/**
 * 帖子审阅与治理工作台。预览时复用作品审核的桌面信息栏和移动端抽屉，
 * 版块、阅读权限及运营状态由帖子详情提供。
 */
import { computed, defineAsyncComponent, ref, useId, watch } from 'vue'
import { useI18n } from '#imports'
import ForumRichText from '../../forum/ForumRichText.vue'
import IconButton from '../../ui/IconButton.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import AdminForumTopicInspector from './AdminForumTopicInspector.vue'
import ReviewEmptyState from '../review/ReviewEmptyState.vue'
import ReviewToolbar from '../review/ReviewToolbar.vue'
import { useReviewInspector } from '../../../composables/admin/useReviewInspector'
import type {
  AdminForumBoard,
  AdminForumTopicItem,
  AdminForumTopicRevisionPayload
} from '../../../features/forum/api/admin'
import type { ForumTopicDetail } from '../../../features/forum/api/forum'
import { useReducedMotion } from '../../../composables/ui/useReducedMotion'
import { UI_TRANSITION_MS } from '../../../utils/uiMotion'

const AdminForumTopicModeratorEditor = defineAsyncComponent(() => import('./AdminForumTopicModeratorEditor.vue'))

const props = withDefaults(defineProps<{
  topic: AdminForumTopicItem
  board?: AdminForumBoard
  detail: ForumTopicDetail | null
  loading?: boolean
  error?: string | null
  busy?: boolean
  /** 从待审队列进入时剩余待审篇数（含当前帖子） */
  queueRemaining?: number | null
}>(), {
  board: undefined,
  loading: false,
  error: null,
  busy: false,
  queueRemaining: null
})

const emit = defineEmits<{
  close: []
  retry: []
  approve: [topic: AdminForumTopicItem]
  reject: [topic: AdminForumTopicItem]
  revise: [payload: AdminForumTopicRevisionPayload, done: () => void]
  togglePin: [topic: AdminForumTopicItem]
  toggleFeatured: [topic: AdminForumTopicItem]
  toggleLocked: [topic: AdminForumTopicItem]
  takeDown: [topic: AdminForumTopicItem]
  restore: [topic: AdminForumTopicItem]
  delete: [topic: AdminForumTopicItem]
}>()

const WB = 'admin.forum.topics.workbench'
const { t } = useI18n()
const reducedMotion = useReducedMotion()

const anchorId = `forum-wb-more-${useId().replaceAll(':', '')}`
const menuOpen = ref(false)
const { compact, inspectorOpen } = useReviewInspector(() => props.topic.id)
const editing = ref(false)
const moderatorEditorRef = ref<InstanceType<typeof AdminForumTopicModeratorEditor> | null>(null)

watch(() => props.topic.id, () => {
  menuOpen.value = false
  editing.value = false
})

const canEdit = computed(() => props.topic.status !== 'DELETED'
  && props.detail !== null && props.detail.status !== 'DRAFT'
  && props.detail.accessible && !props.detail.contentMasked)
const hasMoreMenu = computed(() => props.topic.status !== 'DELETED')
const displayTitle = computed(() => props.detail?.title || props.topic.title)
const pinMenuActionLabel = computed(() => {
  if (props.topic.pinnedScope === 'NONE') return t('admin.forum.topics.actions.pinBoard')
  if (props.topic.pinnedScope === 'BOARD') return t('admin.forum.topics.actions.pinGlobal')
  return t('admin.forum.topics.actions.unpin')
})

const topicBody = ref<HTMLElement | null>(null)

function runMenuAction(fn: () => void) {
  menuOpen.value = false
  fn()
}

function onSaveRevision(payload: AdminForumTopicRevisionPayload) {
  emit('revise', payload, () => {
    editing.value = false
  })
}
</script>

<!-- Material Web components use native named slots. -->
<template>
  <div class="forum-workbench" data-testid="forum-topic-workbench" :aria-label="t(`${WB}.rootLabel`)">
    <ReviewToolbar
      v-slot="{ compactActions }"
      :title="displayTitle"
      :back-label="t(`${WB}.back`)"
      title-test-id="forum-workbench-title"
      back-test-id="forum-workbench-back"
      :editing="editing"
      :busy="busy"
      :editor-status="moderatorEditorRef?.status"
      save-test-id="forum-editor-save"
      @back="editing ? (editing = false) : emit('close')"
      @focus-note="moderatorEditorRef?.focusNote?.()"
      @save="moderatorEditorRef?.triggerSave?.()"
    >
      <IconButton
        v-if="compact"
        variant="standard"
        icon="i-lucide-panel-right"
        data-testid="forum-inspector-toggle"
        :label="t(`${WB}.inspectorToggle`)"
        :aria-expanded="inspectorOpen"
        aria-haspopup="dialog"
        @click="inspectorOpen = true"
      />

      <div v-if="canEdit || topic.status === 'PUBLISHED'" class="review-toolbar__desktop-actions">
        <md-filled-tonal-button
          v-if="canEdit"
          type="button"
          data-testid="forum-workbench-start-editing"
          :disabled="busy || undefined"
          @click="editing = true"
        >
          <UIcon slot="icon" name="i-lucide-pencil" class="size-4" />
          {{ t(`${WB}.startEditing`) }}
        </md-filled-tonal-button>

        <md-outlined-button
          v-if="topic.status === 'PUBLISHED'"
          type="button"
          data-testid="forum-workbench-take-down"
          :disabled="busy || undefined"
          @click="emit('takeDown', topic)"
        >
          <UIcon slot="icon" name="i-lucide-archive-restore" class="size-4" />
          {{ t('admin.forum.topics.actions.takeDown') }}
        </md-outlined-button>
      </div>

      <div
        v-if="topic.status === 'PENDING'"
        class="review-toolbar__decision"
        :class="{ 'review-toolbar__decision--divided': canEdit }"
        data-testid="forum-workbench-decision"
        :title="t(`${WB}.decision.hint`)"
      >
        <span class="sr-only">{{ t(`${WB}.decision.heading`) }}：{{ t(`${WB}.decision.hint`) }}</span>
        <md-outlined-button
          type="button"
          class="ui-danger-action-outlined w-full"
          data-testid="forum-workbench-reject"
          :disabled="busy || undefined"
          @click="emit('reject', topic)"
        >
          <UIcon slot="icon" name="i-lucide-circle-x" />
          {{ t('admin.forum.topics.actions.reject') }}
        </md-outlined-button>
        <md-filled-button
          type="button"
          class="w-full"
          data-testid="forum-workbench-approve"
          :disabled="busy || undefined"
          @click="emit('approve', topic)"
        >
          <UIcon slot="icon" name="i-lucide-circle-check" />
          {{ t('admin.forum.topics.actions.approve') }}
        </md-filled-button>
      </div>

      <div class="review-toolbar__menu-host">
        <md-filled-tonal-button
          v-if="topic.status === 'DELETED'"
          type="button"
          data-testid="forum-workbench-restore"
          :disabled="busy || undefined"
          @click="emit('restore', topic)"
        >
          <UIcon slot="icon" name="i-lucide-rotate-ccw" class="size-4" />
          {{ t('admin.forum.topics.actions.restore') }}
        </md-filled-tonal-button>

        <template v-else-if="hasMoreMenu">
          <span
            v-if="topic.status === 'PUBLISHED'"
            class="sr-only"
            data-testid="forum-workbench-moderation"
          />
          <IconButton
            :id="anchorId"
            variant="standard"
            icon="i-lucide-ellipsis"
            data-testid="forum-workbench-more"
            :label="t('admin.forum.topics.actions.moreActions')"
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
              v-if="compactActions && canEdit"
              data-testid="forum-workbench-menu-edit"
              :disabled="busy || undefined"
              @click="runMenuAction(() => { editing = true })"
            >
              <UIcon slot="start" name="i-lucide-pencil" class="size-4" />
              <div slot="headline">
                {{ t(`${WB}.startEditing`) }}
              </div>
            </md-menu-item>

            <md-divider v-if="compactActions && canEdit && topic.status === 'PUBLISHED'" />

            <md-menu-item
              v-if="topic.status === 'PUBLISHED'"
              data-testid="forum-workbench-pin"
              :disabled="busy || undefined"
              @click="runMenuAction(() => emit('togglePin', topic))"
            >
              <UIcon slot="start" name="i-lucide-pin" class="size-4" />
              <div slot="headline">
                {{ pinMenuActionLabel }}
              </div>
            </md-menu-item>

            <md-menu-item
              v-if="topic.status === 'PUBLISHED'"
              data-testid="forum-workbench-feature"
              :disabled="busy || undefined"
              @click="runMenuAction(() => emit('toggleFeatured', topic))"
            >
              <UIcon slot="start" name="i-lucide-sparkles" class="size-4" />
              <div slot="headline">
                {{ topic.featured ? t('admin.forum.topics.actions.unfeature') : t('admin.forum.topics.actions.setFeatured') }}
              </div>
            </md-menu-item>

            <md-menu-item
              v-if="topic.status === 'PUBLISHED'"
              data-testid="forum-workbench-lock"
              :disabled="busy || undefined"
              @click="runMenuAction(() => emit('toggleLocked', topic))"
            >
              <UIcon slot="start" :name="topic.locked ? 'i-lucide-lock-open' : 'i-lucide-lock'" class="size-4" />
              <div slot="headline">
                {{ topic.locked ? t('admin.forum.topics.actions.unlock') : t('admin.forum.topics.actions.lockReplies') }}
              </div>
            </md-menu-item>

            <md-divider v-if="topic.status === 'PUBLISHED' || (compactActions && canEdit)" />

            <md-menu-item
              v-if="compactActions && topic.status === 'PUBLISHED'"
              data-testid="forum-workbench-menu-take-down"
              :disabled="busy || undefined"
              @click="runMenuAction(() => emit('takeDown', topic))"
            >
              <UIcon slot="start" name="i-lucide-archive-restore" class="size-4" />
              <div slot="headline">
                {{ t('admin.forum.topics.actions.takeDown') }}
              </div>
            </md-menu-item>

            <md-menu-item
              data-testid="forum-workbench-delete"
              :disabled="busy || undefined"
              @click="runMenuAction(() => emit('delete', topic))"
            >
              <UIcon slot="start" name="i-lucide-trash-2" class="size-4 text-[var(--md-sys-color-error)]" />
              <div slot="headline" class="text-[var(--md-sys-color-error)]">
                {{ t('admin.forum.topics.actions.delete') }}
              </div>
            </md-menu-item>
          </md-menu>
        </template>
      </div>
    </ReviewToolbar>

    <Transition name="ui-pane" mode="out-in" :duration="reducedMotion ? UI_TRANSITION_MS.reduced : UI_TRANSITION_MS.pane">
      <AdminForumTopicModeratorEditor
        v-if="editing && detail"
        :key="detail.id"
        ref="moderatorEditorRef"
        :detail="detail"
        :busy="busy"
        @save="onSaveRevision"
      />

      <div v-else key="preview" class="forum-layout">
        <div class="forum-document">
          <div v-if="detail?.authorBanned" class="forum-notice">
            <UIcon name="i-lucide-shield-alert" class="mt-0.5 size-4 shrink-0" />
            <span>{{ t(`${WB}.authorBannedNotice`) }}</span>
          </div>

          <section v-if="topic.status === 'DELETED'" class="forum-stage-card">
            <div class="deleted-placeholder">
              <span class="deleted-placeholder__icon">
                <UIcon name="i-lucide-archive-restore" class="size-5" />
              </span>
              <div class="min-w-0">
                <strong class="block text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                  {{ t(`${WB}.deletedNoticeTitle`) }}
                </strong>
                <p class="mt-1 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t(`${WB}.deletedNoticeHint`) }}
                </p>
              </div>
            </div>
          </section>

          <section v-else-if="loading && !detail" class="forum-body-card">
            <div class="space-y-4 py-2">
              <div class="ef-shimmer h-6 w-2/5 rounded-lg" />
              <div class="ef-shimmer h-36 w-full rounded-2xl" />
              <div class="ef-shimmer h-24 w-11/12 rounded-2xl" />
            </div>
          </section>

          <section v-else-if="error && !detail" class="forum-body-card">
            <LoadErrorState
              compact
              :message="error"
              :pending="loading"
              @retry="emit('retry')"
            />
          </section>

          <template v-else>
            <section ref="topicBody" class="forum-body-card" data-testid="forum-workbench-body">
              <ForumRichText
                v-if="detail?.accessible && !detail.contentMasked && detail.contentHtml?.trim()"
                :html="detail.contentHtml"
                variant="reading"
                reveal-hidden-rules
              />
              <ReviewEmptyState v-else icon="i-lucide-file-text" :message="t(`${WB}.bodyEmpty`)" />
            </section>
          </template>
        </div>

        <AdminForumTopicInspector
          :key="topic.id"
          v-model:open="inspectorOpen"
          :embedded="compact"
          :topic="topic"
          :detail="detail"
          :board="board"
          :body="topicBody"
          :queue-remaining="queueRemaining"
          :loading="loading"
        />
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.forum-workbench {
  display: grid;
  gap: 12px;
  color: var(--md-sys-color-on-surface);
}

.forum-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 348px;
  gap: 20px;
  align-items: start;
}

.forum-document {
  display: grid;
  min-width: 0;
  gap: 16px;
}

.forum-notice {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 16px;
  border-radius: var(--md-sys-shape-large, 16px);
  color: var(--md-sys-color-on-error-container);
  background: var(--md-sys-color-error-container);
  font-size: 13px;
  line-height: 1.5;
}

.forum-stage-card,
.forum-body-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  padding: 24px 28px;
  border-radius: var(--md-sys-shape-extra-large, 24px);
  overflow-wrap: break-word;
  background: var(--md-sys-color-surface-container-low);
}

.deleted-placeholder {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.deleted-placeholder__icon {
  display: grid;
  width: 40px;
  height: 40px;
  flex: none;
  place-items: center;
  border-radius: 12px;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

@media (max-width: 1120px) {
  .forum-layout {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }
}

@media (max-width: 780px) {
  .forum-stage-card,
  .forum-body-card {
    padding: 16px 18px;
    border-radius: 20px;
  }
}
</style>
