<script setup lang="ts">
import { computed, defineAsyncComponent, reactive, ref, shallowRef, watch } from 'vue'
import { useI18n } from '#imports'
import StatusBadge from '../../ui/StatusBadge.vue'
import AdminForumTopicPoll from './AdminForumTopicPoll.vue'
import ForumSubjectPicker from '../../forum/ForumSubjectPicker.vue'
import ModeratorCoverField from '../review/editor/ModeratorCoverField.vue'
import ModeratorRevisionNote from '../review/editor/ModeratorRevisionNote.vue'
import type { MediaAssetCatalogLoader } from '../../../composables/media/useMediaAssetCatalog'
import type { MediaAssetSummary } from '../../../features/media/model/asset'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useFileUpload } from '../../../composables/ui/useFileUpload'
import { fetchAdminForumTopicImages, type AdminForumTopicRevisionPayload } from '../../../features/forum/api/admin'
import type { ForumTopicDetail, ForumViewAccess } from '../../../features/forum/api/forum'
import { FORUM_TITLE_MAX_LENGTH, forumTitleError } from '../../../features/forum/model/topicWriting'
import { FORUM_SUBJECT_MAX_LENGTH } from '../../../features/forum/model/subject'
import { forumHiddenRuleLabels } from '../../../features/forum/presentation/hiddenContent'
import { isAbortError } from '../../../utils/abortError'
import { safeImageUrl } from '../../../utils/safeUrl'
import { extractMediaAssetId, mediaAssetContentUrl } from '../../../utils/mediaAssetUrl'
import { textOf } from '../../../utils/controlValue'

const ContentRichTextEditor = defineAsyncComponent(() => import('../../content/editor/ContentRichTextEditor.vue'))
const MediaAssetLibraryDialog = defineAsyncComponent(() => import('../../content/editor/MediaAssetLibraryDialog.vue'))

const MAX_TAGS = 5
const VIEW_ACCESS_OPTIONS: readonly ForumViewAccess[] = ['PUBLIC', 'SIGNIN', 'REPLY', 'VIP']

const props = withDefaults(defineProps<{
  detail: ForumTopicDetail
  busy?: boolean
}>(), {
  busy: false
})

const emit = defineEmits<{
  save: [payload: AdminForumTopicRevisionPayload]
}>()

const ED = 'admin.forum.topics.workbench.editor'
const INSPECTOR = 'admin.content.review.moderatorEditor.inspector'
const { t } = useI18n()
const feedback = useFeedback()
const revisionNote = ref<InstanceType<typeof ModeratorRevisionNote> | null>(null)
const { upload: uploadCover, uploading: coverUploading, accept: coverAccept } = useFileUpload()
const coverInput = ref<HTMLInputElement | null>(null)
const coverFilename = ref('')
const libraryOpen = ref(false)
const insertImages = shallowRef<((assets: MediaAssetSummary[]) => void) | null>(null)
const imageScopes = computed(() => [
  { value: 'SELF', label: t(`${ED}.myImages`) },
  { value: 'TOPIC', label: t(`${ED}.topicImages`) }
])
const loadImages: MediaAssetCatalogLoader = (query, context) => fetchAdminForumTopicImages(props.detail.id, {
  scope: query.scope === 'TOPIC' ? 'TOPIC' : 'SELF',
  keyword: query.keyword,
  cursor: query.cursor,
  size: query.size
}, context)
const tagInput = ref('')

// 工作台按帖子 ID 重建编辑器，改动摘要始终与本次打开时的原稿比较。
const original = {
  title: props.detail.title,
  content: props.detail.contentHtml,
  coverImage: props.detail.coverImage || '',
  viewAccess: props.detail.topicViewAccess ?? props.detail.viewAccess,
  topic: props.detail.labels.find(item => item.kind === 'TOPIC')?.name ?? '',
  tags: props.detail.labels.filter(item => item.kind === 'TAG').map(item => item.name)
}
const draft = reactive({ ...original, tags: [...original.tags], note: '' })
const subjectName = computed(() => draft.topic.trim().replace(/^#+/, '').trim())
const changes = computed(() => {
  const fields: string[] = []
  if (draft.title.trim() !== original.title) fields.push(t(`${ED}.title`))
  if (draft.content !== original.content) fields.push(t(`${INSPECTOR}.changedFields.body`))
  if (draft.coverImage !== original.coverImage) fields.push(t(`${ED}.coverHeading`))
  if (draft.viewAccess !== original.viewAccess) fields.push(t(`${ED}.viewAccess`))
  if (subjectName.value !== original.topic) fields.push(t('forum.editor.topicLabel'))
  if (draft.tags.length !== original.tags.length || draft.tags.some(tag => !original.tags.includes(tag))) {
    fields.push(t('forum.editor.tagsLabel'))
  }
  return fields
})

const resolvedCover = computed(() => safeImageUrl(draft.coverImage))
const usedCoverIds = computed(() => {
  const id = extractMediaAssetId(draft.coverImage)
  return id ? [id] : []
})

const status = computed(() => {
  const titleError = forumTitleError(draft.title)
  const missingNote = !draft.note.trim()
  let blockReason = ''
  if (titleError) blockReason = t(titleError)
  else if (!draft.content.trim()) blockReason = t('forum.editor.contentRequired')
  else if (missingNote) blockReason = t(`${INSPECTOR}.blockReasons.missingNote`)
  return {
    canSave: !blockReason && !props.busy && !coverUploading.value,
    changedCount: changes.value.length,
    missingNote,
    blockReason
  }
})

function addTag() {
  const clean = tagInput.value.trim().replace(/^#+/, '').trim()
  tagInput.value = ''
  if (!clean || clean.length > 24) return
  if (draft.tags.length >= MAX_TAGS || draft.tags.includes(clean)) return
  draft.tags.push(clean)
}

function removeTag(tag: string) {
  draft.tags = draft.tags.filter(item => item !== tag)
}

function openLibrary(insert?: (assets: MediaAssetSummary[]) => void) {
  if (props.busy || (!insert && coverUploading.value)) return
  insertImages.value = insert ?? null
  libraryOpen.value = true
}

function setCover(url: string, filename = '') {
  draft.coverImage = url
  coverFilename.value = filename
}

function pickCover(asset: MediaAssetSummary) {
  if (!props.busy && !coverUploading.value) setCover(mediaAssetContentUrl(asset.id), asset.originalFilename)
}

function finishInsertion(assets: MediaAssetSummary[]) {
  insertImages.value?.(assets)
  insertImages.value = null
}

watch(libraryOpen, (open) => {
  if (!open) insertImages.value = null
})

async function onCoverFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || props.busy || coverUploading.value) return
  try {
    setCover(await uploadCover(file), file.name)
  } catch (err) {
    if (isAbortError(err)) return
    feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
  }
}

function submit() {
  if (!status.value.canSave) return
  addTag()
  emit('save', {
    title: draft.title.trim(),
    content: draft.content,
    coverImage: draft.coverImage.trim(),
    viewAccess: draft.viewAccess,
    topic: subjectName.value,
    tags: [...draft.tags],
    note: draft.note.trim()
  })
}

function focusNote() {
  revisionNote.value?.focusNote()
}

defineExpose({ triggerSave: submit, focusNote, status })
</script>

<!-- Material Web components use native named slots. -->
<template>
  <div class="moderator-editor" data-testid="forum-moderator-editor">
    <input
      ref="coverInput"
      type="file"
      class="sr-only"
      :accept="coverAccept"
      @change="onCoverFileChange"
    >

    <div class="moderator-editor__main">
      <section class="editor-card">
        <header class="editor-card__header">
          <div class="flex items-center gap-2.5">
            <span class="editor-card__badge"><UIcon name="i-lucide-file-pen-line" class="size-4" /></span>
            <h3 class="m-0 text-sm font-bold">
              {{ t(`${ED}.contentHeading`) }}
            </h3>
          </div>
          <StatusBadge
            size="sm"
            tone="primary"
            :label="t(`admin.forum.topics.drawer.types.${detail.type}`)"
          />
        </header>

        <div class="title-access-grid">
          <md-outlined-text-field
            class="material-field"
            data-testid="forum-editor-title"
            :label="t(`${ED}.title`)"
            required
            :maxlength="FORUM_TITLE_MAX_LENGTH"
            :disabled="busy || undefined"
            :value="draft.title"
            @input="draft.title = textOf($event)"
          />

          <md-outlined-select
            class="material-field"
            data-testid="forum-editor-access"
            menu-positioning="fixed"
            :label="t(`${ED}.viewAccess`)"
            :value="draft.viewAccess"
            :disabled="busy || undefined"
            @change="draft.viewAccess = textOf($event) as ForumViewAccess"
          >
            <md-select-option
              v-for="access in VIEW_ACCESS_OPTIONS"
              :key="access"
              :value="access"
              :display-text="t(`admin.forum.topics.drawer.viewAccess.${access}`)"
            >
              <div slot="headline">
                {{ t(`admin.forum.topics.drawer.viewAccess.${access}`) }}
              </div>
            </md-select-option>
          </md-outlined-select>
        </div>

        <div class="topic-tags-grid">
          <ForumSubjectPicker v-model="draft.topic" :disabled="busy">
            <template #trigger="{ open }">
              <md-outlined-text-field
                class="material-field"
                data-testid="forum-editor-topic"
                :label="t('forum.editor.topicLabel')"
                :placeholder="t(`${ED}.topicPlaceholder`)"
                :maxlength="FORUM_SUBJECT_MAX_LENGTH"
                :value="draft.topic"
                :disabled="busy || undefined"
                @input="draft.topic = textOf($event)"
              >
                <md-icon-button
                  slot="trailing-icon"
                  type="button"
                  data-testid="forum-editor-choose-topic"
                  :title="t('forum.subject.choose')"
                  :aria-label="t('forum.subject.choose')"
                  :disabled="busy || undefined"
                  @click="open"
                >
                  <UIcon name="i-lucide-search" class="size-4" />
                </md-icon-button>
              </md-outlined-text-field>
            </template>
          </ForumSubjectPicker>

          <div class="min-w-0 space-y-2">
            <md-outlined-text-field
              class="material-field"
              data-testid="forum-editor-tag-input"
              :label="t(`${ED}.tags`)"
              :placeholder="t(`${ED}.tagPlaceholder`)"
              :maxlength="24"
              :disabled="busy || draft.tags.length >= MAX_TAGS || undefined"
              :value="tagInput"
              @input="tagInput = textOf($event)"
              @keydown.enter.prevent="!$event.isComposing && addTag()"
            >
              <md-icon-button
                slot="trailing-icon"
                type="button"
                data-testid="forum-editor-tag-add"
                :title="t('creator.editor.addTag')"
                :aria-label="t('creator.editor.addTag')"
                :disabled="busy || !tagInput.trim() || draft.tags.length >= MAX_TAGS || undefined"
                @click="addTag"
              >
                <UIcon name="i-lucide-plus" class="size-4" />
              </md-icon-button>
            </md-outlined-text-field>
            <md-chip-set v-if="draft.tags.length">
              <md-input-chip
                v-for="tag in draft.tags"
                :key="tag"
                :label="tag"
                remove-only
                :disabled="busy || undefined"
                @remove.prevent="removeTag(tag)"
              />
            </md-chip-set>
          </div>
        </div>

        <div class="space-y-2">
          <span class="block text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${ED}.bodyLabel`) }}
          </span>
          <ContentRichTextEditor
            v-model="draft.content"
            :disabled="busy"
            :pick-images="openLibrary"
            :max-length="300000"
            :preserved-hidden-rules="forumHiddenRuleLabels"
            mentions
            test-id="forum-editor-content"
          />
        </div>
      </section>
      <AdminForumTopicPoll v-if="detail.poll" :poll="detail.poll" class="editor-card" />
    </div>

    <aside :aria-label="t(`${ED}.note`)" class="moderator-editor__aside">
      <section class="editor-card">
        <header class="flex items-center gap-2.5">
          <span class="editor-card__badge"><UIcon name="i-lucide-clipboard-check" class="size-4" /></span>
          <h3 class="m-0 text-sm font-bold">
            {{ t(`${ED}.note`) }}
          </h3>
        </header>

        <div class="context-grid">
          <div>
            <span>{{ t('admin.forum.topics.workbench.info.board') }}</span>
            <strong class="truncate" :title="detail.boardName">{{ detail.boardName }}</strong>
          </div>
          <div>
            <span>{{ t('admin.forum.topics.workbench.author.eyebrow') }}</span>
            <strong class="truncate" :title="detail.author.displayName">{{ detail.author.displayName }}</strong>
          </div>
        </div>

        <ModeratorRevisionNote
          ref="revisionNote"
          v-model:note="draft.note"
          test-prefix="forum"
          :changes="changes"
          :hint="t(`${ED}.noteHint`)"
          :max-length="500"
          :save-block-reason="status.blockReason"
          :busy="busy"
        />
      </section>

      <section class="editor-card">
        <ModeratorCoverField
          test-prefix="forum"
          :heading="t(`${ED}.coverHeading`)"
          :has-cover="Boolean(draft.coverImage)"
          :preview-url="resolvedCover"
          :filename="coverFilename"
          :disabled="busy"
          :uploading="coverUploading"
          library
          @pick="openLibrary()"
          @upload="coverInput?.click()"
          @clear="setCover('')"
        />
      </section>
    </aside>

    <MediaAssetLibraryDialog
      v-if="libraryOpen"
      v-model:open="libraryOpen"
      kind="IMAGE"
      :scopes="imageScopes"
      :loader="loadImages"
      :multiple="Boolean(insertImages)"
      :purpose="insertImages ? 'insert' : 'select'"
      :title-override="insertImages ? undefined : t(`${ED}.coverHeading`)"
      :used-ids="insertImages ? [] : usedCoverIds"
      @select="pickCover"
      @select-many="finishInsertion"
      @cancel="finishInsertion([])"
    />
  </div>
</template>

<style scoped src="../../../assets/css/moderator-editor.css" />

<style scoped>
.title-access-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 188px;
  gap: 12px;
  align-items: start;
}

.topic-tags-grid {
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}

.material-field {
  width: 100%;
  min-width: 0;
}

.context-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.context-grid > div {
  display: grid;
  min-width: 0;
  gap: 2px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--md-sys-color-surface-container);
}

.context-grid span {
  font-size: 11px;
  color: var(--md-sys-color-on-surface-variant);
}

.context-grid strong {
  font-size: 12.5px;
  font-weight: 700;
}

@media (max-width: 780px) {
  .title-access-grid,
  .topic-tags-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
