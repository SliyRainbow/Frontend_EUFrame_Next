<script setup lang="ts">
/**
 * 审核员修订：直接修正线上内容的展示部分（标题、简介、标签、封面、正文），补附件、替换引用的文件。
 * 作者、投稿类型不能改；每次修订都要写内部说明，记进审核历史。
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ContentRichTextEditor from '../../content/editor/ContentRichTextEditor.vue'
import ReviewMediaEditor from './ReviewMediaEditor.vue'
import type { ContentReviewDetail } from '../../../features/content/model/content-review'
import type {
  ModeratorAttachmentPayload,
  ModeratorMediaReplacementPayload,
  ModeratorRevisionPayload
} from '../../../features/content/api/content-review'

const props = defineProps<{ detail: ContentReviewDetail, busy?: boolean }>()
const emit = defineEmits<{ cancel: [], save: [payload: ModeratorRevisionPayload] }>()

const EDITOR = 'admin.content.review.moderatorEditor'
const MAX_TAGS = 30
const ATTACHMENT_ROLES = new Set(['ATTACHMENT', 'SOURCE', 'DOWNLOAD', 'PROMOTION'])

const { t } = useI18n()
const tagInput = ref('')
const draft = reactive({
  title: '', summary: '', bodyHtml: '', coverAssetId: null as string | null, tags: [] as string[],
  attachments: [] as ModeratorAttachmentPayload[], replacements: [] as ModeratorMediaReplacementPayload[], note: ''
})

const imageOptions = computed(() => props.detail.media.filter(media => media.mediaKind === 'IMAGE' && media.status === 'READY'))
const selectedCoverUrl = computed(() => {
  if (!draft.coverAssetId) return null
  return imageOptions.value.find(item => item.id === draft.coverAssetId)?.previewUrl ?? props.detail.current.cover?.url ?? null
})
const canSave = computed(() => Boolean(draft.title.trim() && draft.note.trim()) && !props.busy)

watch(() => [props.detail.id, props.detail.version], reset, { immediate: true })

function reset() {
  const current = props.detail.current
  draft.title = current.title
  draft.summary = current.summary
  draft.bodyHtml = current.bodyHtml
  draft.coverAssetId = current.cover?.id ?? null
  draft.tags = [...current.tags]
  draft.attachments = props.detail.media.filter(media => ATTACHMENT_ROLES.has(media.role)).map(media => ({
    assetId: media.id, role: media.role as ModeratorAttachmentPayload['role'], caption: media.caption ?? media.originalFilename ?? undefined
  }))
  draft.replacements = []
  draft.note = ''
  tagInput.value = ''
}

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function addTags() {
  const additions = tagInput.value.split(/[,，\n]/).map(tag => tag.trim()).filter(Boolean)
  for (const tag of additions) {
    if (draft.tags.length >= MAX_TAGS) break
    if (!draft.tags.some(item => item.toLocaleLowerCase() === tag.toLocaleLowerCase())) draft.tags.push(tag)
  }
  tagInput.value = ''
}

function save() {
  if (!canSave.value) return
  emit('save', {
    title: draft.title.trim(),
    summary: draft.summary.trim(),
    bodyHtml: draft.bodyHtml,
    coverAssetId: draft.coverAssetId,
    tags: [...draft.tags],
    attachments: [...draft.attachments],
    mediaReplacements: [...draft.replacements],
    note: draft.note.trim(),
    version: props.detail.version
  })
}
</script>

<!-- Material Web components use native named slots; Vue's deprecated slot-attribute rule only targets Vue components. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div data-testid="review-moderator-editor" class="moderator-editor">
    <section class="moderator-editor__section">
      <div class="moderator-editor__heading">
        <div><p class="review-eyebrow">{{ t(`${EDITOR}.info.eyebrow`) }}</p><h3>{{ t(`${EDITOR}.info.heading`) }}</h3></div>
        <p>{{ t(`${EDITOR}.info.hint`) }}</p>
      </div>
      <md-outlined-text-field
        class="material-field" data-testid="review-editor-title" :label="t(`${EDITOR}.info.title`)" required :value="draft.title" :maxlength="200"
        @input="draft.title = valueFromEvent($event)"
      />
      <md-outlined-text-field
        class="material-field" type="textarea" :label="t(`${EDITOR}.info.summary`)" :rows="4"
        :value="draft.summary" :maxlength="500" @input="draft.summary = valueFromEvent($event)"
      />
      <div class="moderator-editor__tags">
        <md-outlined-text-field
          class="material-field" :label="t(`${EDITOR}.info.tags`)" :value="tagInput" :maxlength="60"
          :supporting-text="t(`${EDITOR}.info.tagsHint`)" @input="tagInput = valueFromEvent($event)"
          @keydown.enter.prevent="addTags" @blur="addTags"
        />
        <md-chip-set v-if="draft.tags.length" :aria-label="t(`${EDITOR}.info.tagsLabel`)">
          <md-input-chip v-for="(tag, index) in draft.tags" :key="`${tag}-${index}`" :label="tag" remove-only @remove="draft.tags.splice(index, 1)" />
        </md-chip-set>
      </div>
    </section>

    <md-divider />

    <section class="moderator-editor__section">
      <div class="moderator-editor__heading">
        <div><p class="review-eyebrow">{{ t(`${EDITOR}.cover.eyebrow`) }}</p><h3>{{ t(`${EDITOR}.cover.heading`) }}</h3></div>
      </div>
      <div class="moderator-editor__cover">
        <div class="moderator-editor__cover-preview">
          <img v-if="selectedCoverUrl" loading="lazy" decoding="async" :src="selectedCoverUrl" :alt="t(`${EDITOR}.cover.selectedAlt`)">
          <span v-else><UIcon name="i-lucide-image-off" />{{ t(`${EDITOR}.cover.empty`) }}</span>
        </div>
        <div class="moderator-editor__cover-options" role="radiogroup" :aria-label="t(`${EDITOR}.cover.groupLabel`)">
          <label>
            <md-radio name="review-cover" value="none" :checked="draft.coverAssetId === null" @change="draft.coverAssetId = null" />
            <span>{{ t(`${EDITOR}.cover.none`) }}</span>
          </label>
          <label v-for="media in imageOptions" :key="media.id">
            <md-radio name="review-cover" :value="media.id" :checked="draft.coverAssetId === media.id" @change="draft.coverAssetId = media.id" />
            <img loading="lazy" decoding="async" :src="media.previewUrl" alt="">
            <span>{{ media.originalFilename || t(`${EDITOR}.cover.imageFallback`, { id: media.id }) }}</span>
          </label>
          <p v-if="!imageOptions.length">{{ t(`${EDITOR}.cover.noImages`) }}</p>
        </div>
      </div>
    </section>

    <md-divider />

    <section class="moderator-editor__section">
      <div class="moderator-editor__heading">
        <div><p class="review-eyebrow">{{ t(`${EDITOR}.media.eyebrow`) }}</p><h3>{{ t(`${EDITOR}.media.heading`) }}</h3></div>
        <p>{{ t(`${EDITOR}.media.hint`) }}</p>
      </div>
      <ReviewMediaEditor
        :media="detail.media" :attachments="draft.attachments" :replacements="draft.replacements" :disabled="busy"
        @update:attachments="draft.attachments = $event" @update:replacements="draft.replacements = $event"
      />
    </section>

    <md-divider />

    <section class="moderator-editor__section">
      <div class="moderator-editor__heading">
        <div><p class="review-eyebrow">{{ t(`${EDITOR}.body.eyebrow`) }}</p><h3>{{ t(`${EDITOR}.body.heading`) }}</h3></div>
      </div>
      <ContentRichTextEditor v-model="draft.bodyHtml" :max-length="500000" test-id="admin-review-body" />
    </section>

    <md-divider />

    <section class="moderator-editor__section">
      <md-outlined-text-field
        class="material-field" data-testid="review-editor-note" type="textarea" :label="t(`${EDITOR}.note`)" required :rows="3"
        :value="draft.note" :maxlength="1000" :supporting-text="t(`${EDITOR}.noteHint`)" @input="draft.note = valueFromEvent($event)"
      />
      <div class="moderator-editor__actions">
        <md-text-button :disabled="busy" @click="emit('cancel')">{{ t(`${EDITOR}.cancel`) }}</md-text-button>
        <md-filled-button data-testid="review-editor-save" :disabled="!canSave" @click="save">
          <UIcon slot="icon" name="i-lucide-save" />{{ t(`${EDITOR}.save`) }}
        </md-filled-button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.moderator-editor__section { display:grid; gap:20px; padding:28px 32px; }
.moderator-editor__heading { display:flex; align-items:start; justify-content:space-between; gap:16px; }
.moderator-editor__heading h3 { margin:4px 0 0; font-size:18px; font-weight:600; }
.moderator-editor__heading > p,.moderator-editor__cover-options p { color:var(--md-sys-color-on-surface-variant); font-size:13px; }
.review-eyebrow { margin:0; color:var(--md-sys-color-primary); font-size:11px; font-weight:700; letter-spacing:.08em; text-transform:uppercase; }
.material-field { width:100%; }
.moderator-editor__tags { display:grid; gap:10px; }
.moderator-editor__tags md-chip-set { display:flex; flex-wrap:wrap; gap:6px; }
.moderator-editor__cover { display:grid; grid-template-columns:minmax(260px,42%) 1fr; gap:24px; }
.moderator-editor__cover-preview { display:grid; aspect-ratio:16/9; place-items:center; overflow:hidden; border-radius:var(--md-sys-shape-large,16px); color:var(--md-sys-color-on-surface-variant); background:var(--md-sys-color-surface-container-high); font-size:13px; }
.moderator-editor__cover-preview > img { width:100%; height:100%; object-fit:cover; }
.moderator-editor__cover-preview > span { display:flex; align-items:center; flex-direction:column; gap:8px; }
.moderator-editor__cover-options { display:flex; flex-direction:column; gap:4px; }
.moderator-editor__cover-options label { display:flex; min-height:52px; align-items:center; gap:10px; padding:4px 8px; border-radius:var(--md-sys-shape-medium,12px); cursor:pointer; }
.moderator-editor__cover-options label:hover { background:var(--md-sys-color-surface-container-low); }
.moderator-editor__cover-options img { width:64px; aspect-ratio:16/9; border-radius:8px; object-fit:cover; }
.moderator-editor__cover-options span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13px; }
.moderator-editor__actions { display:flex; justify-content:flex-end; gap:8px; }
@media (max-width:700px) { .moderator-editor__section { padding:22px 18px; } .moderator-editor__cover { grid-template-columns:1fr; } }
</style>
