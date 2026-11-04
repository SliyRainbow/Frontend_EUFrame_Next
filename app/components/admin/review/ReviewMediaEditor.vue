<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useI18n } from '#imports'
import { useMediaUpload } from '../../../composables/content/useMediaUpload'
import { useUploadPolicy } from '../../../composables/system/useUploadPolicy'
import type { UploadCategoryKey } from '../../../types/system'
import { fileExtension, uploadCategoryOfMediaKind } from '../../../utils/upload-policy'
import type { ReviewMediaItem } from '../../../features/content/model/content-review'
import type { ModeratorAttachmentPayload, ModeratorMediaReplacementPayload } from '../../../features/content/api/content-review'
import { resolveErrorMessage } from '../../../utils/error-message'

const props = defineProps<{
  media: ReviewMediaItem[]
  attachments: ModeratorAttachmentPayload[]
  replacements: ModeratorMediaReplacementPayload[]
  disabled?: boolean
}>()
const emit = defineEmits<{
  'update:attachments': [value: ModeratorAttachmentPayload[]]
  'update:replacements': [value: ModeratorMediaReplacementPayload[]]
}>()

const MEDIA_EDITOR = 'admin.content.review.mediaEditor'
/** 附件用途，同时作为下拉选项和「哪些角色不是可替换主媒体」的判定依据。 */
const ATTACHMENT_ROLES: ModeratorAttachmentPayload['role'][] = ['ATTACHMENT', 'SOURCE', 'DOWNLOAD', 'PROMOTION']
/** 补附件时按扩展名在这些类别里找归属（站内小图那一类不走这里） */
const ATTACHMENT_CATEGORIES: UploadCategoryKey[] = ['document', 'archive', 'image', 'video', 'audio']

const { t, te } = useI18n()
const fileInput = ref<HTMLInputElement | null>(null)
const uploadPurpose = ref<{ mode: 'attachment' } | { mode: 'replace'; media: ReviewMediaItem } | null>(null)
const uploadMessage = ref('')
const attachmentRole = ref<ModeratorAttachmentPayload['role']>('ATTACHMENT')
const { createTask } = useMediaUpload()
const uploadPolicy = useUploadPolicy()
const editableMedia = computed(() => props.media.filter(item =>
  item.editable && !ATTACHMENT_ROLES.includes(item.role as ModeratorAttachmentPayload['role'])))
const mediaById = computed(() => new Map(props.media.map(item => [item.id, item])))

/** 替换沿用原媒体的类别；补附件按扩展名在附件可用的类别里找 */
function uploadCategoryFor(file: File, replacingKind?: string): UploadCategoryKey | null {
  if (replacingKind) return uploadCategoryOfMediaKind(replacingKind)
  const extension = fileExtension(file.name)
  return ATTACHMENT_CATEGORIES.find(category => uploadPolicy.rule(category).extensions.includes(extension)) ?? null
}

function acceptForKind(kind?: string): string {
  const replacing = kind ? uploadCategoryOfMediaKind(kind) : null
  const categories = kind ? (replacing ? [replacing] : []) : ATTACHMENT_CATEGORIES
  return categories.map(category => uploadPolicy.accept(category)).filter(Boolean).join(',')
}

async function chooseAttachment(): Promise<void> {
  uploadPurpose.value = { mode: 'attachment' }
  uploadMessage.value = ''
  await nextTick()
  fileInput.value?.click()
}

async function chooseReplacement(media: ReviewMediaItem): Promise<void> {
  uploadPurpose.value = { mode: 'replace', media }
  uploadMessage.value = ''
  await nextTick()
  fileInput.value?.click()
}

function chooseAttachmentReplacement(assetId: string): void {
  const media = mediaById.value.get(assetId)
  if (media) void chooseReplacement(media)
}

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

async function uploadSelected(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const purpose = uploadPurpose.value
  if (!file || !purpose) return
  const category = uploadCategoryFor(file, purpose.mode === 'replace' ? purpose.media.mediaKind : undefined)
  const problem = category ? uploadPolicy.problem(file, category) : t(`${MEDIA_EDITOR}.upload.unsupported`, { name: file.name })
  if (!category || problem) {
    uploadMessage.value = problem
    return
  }
  uploadMessage.value = t(`${MEDIA_EDITOR}.upload.uploading`, { name: file.name })
  try {
    // 投稿媒体的类别名与媒体类型一一对应（image → IMAGE）
    const task = createTask(file, category.toUpperCase())
    await task.start()
    const assetId = task.completion?.assetId ?? task.session?.assetId
    if (!assetId) throw new Error(t(`${MEDIA_EDITOR}.upload.missingAsset`))
    if (purpose.mode === 'attachment') {
      emit('update:attachments', [...props.attachments, { assetId: String(assetId), role: attachmentRole.value, caption: file.name }])
    } else {
      emit('update:replacements', [
        ...props.replacements.filter(item => item.oldAssetId !== purpose.media.id),
        { oldAssetId: purpose.media.id, newAssetId: String(assetId) }
      ])
    }
    uploadMessage.value = t(`${MEDIA_EDITOR}.upload.done`, { name: file.name })
  } catch (error) {
    uploadMessage.value = resolveErrorMessage(error, t, `${MEDIA_EDITOR}.upload.failed`)
  }
}

function removeAttachment(index: number): void {
  const removedAssetId = props.attachments[index]?.assetId
  emit('update:attachments', props.attachments.filter((_, itemIndex) => itemIndex !== index))
  if (removedAssetId) emit('update:replacements', props.replacements.filter(item => item.oldAssetId !== removedAssetId))
}

function clearReplacement(mediaId: string): void {
  emit('update:replacements', props.replacements.filter(item => item.oldAssetId !== mediaId))
}

function replacementId(mediaId: string): string | null {
  return props.replacements.find(item => item.oldAssetId === mediaId)?.newAssetId ?? null
}

/** 后端枚举可能新增取值；没有对应文案时显示原始枚举，不显示空白。 */
function translateEnum(group: 'role' | 'kind', value: string): string {
  const key = `${MEDIA_EDITOR}.${group}.${value}`
  return te(key) ? t(key) : value
}

function roleLabel(role: string): string {
  return translateEnum('role', role)
}

function mediaKindLabel(kind: string): string {
  return translateEnum('kind', kind)
}
</script>

<!-- Material Web components use native named icon slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section class="media-editor">
    <input ref="fileInput" class="sr-only" type="file" :accept="acceptForKind(uploadPurpose?.mode === 'replace' ? uploadPurpose.media.mediaKind : undefined)" @change="uploadSelected">

    <div class="media-editor__group">
      <div class="media-editor__heading">
        <div>
          <h4>{{ t(`${MEDIA_EDITOR}.attachments.heading`) }}</h4>
          <p>{{ t(`${MEDIA_EDITOR}.attachments.hint`) }}</p>
        </div>
      </div>
      <div class="attachment-actions">
        <md-outlined-select
          :label="t(`${MEDIA_EDITOR}.attachments.role`)" :value="attachmentRole"
          @change="attachmentRole = valueFromEvent($event) as ModeratorAttachmentPayload['role']"
        >
          <md-select-option
            v-for="role in ATTACHMENT_ROLES" :key="role" :value="role"
            :headline="t(`${MEDIA_EDITOR}.role.${role}`)"
          />
        </md-outlined-select>
        <md-outlined-button :disabled="disabled" @click="chooseAttachment">
          <UIcon slot="icon" name="i-lucide-paperclip" />{{ t(`${MEDIA_EDITOR}.attachments.add`) }}
        </md-outlined-button>
      </div>
      <div v-if="attachments.length" class="attachment-list">
        <article v-for="(attachment, index) in attachments" :key="`${attachment.assetId}-${index}`">
          <UIcon name="i-lucide-file-check-2" />
          <div>
            <strong>{{ attachment.caption || t(`${MEDIA_EDITOR}.assetFallback`, { id: attachment.assetId }) }}</strong>
            <span>{{ roleLabel(attachment.role) }} · {{ t(`${MEDIA_EDITOR}.assetFallback`, { id: attachment.assetId }) }}</span>
            <span v-if="replacementId(attachment.assetId)" class="replacement">
              {{ t(`${MEDIA_EDITOR}.willReplace`, { id: replacementId(attachment.assetId) }) }}
            </span>
          </div>
          <md-text-button
            v-if="mediaById.has(attachment.assetId)" :disabled="disabled"
            @click="chooseAttachmentReplacement(attachment.assetId)"
          >
            {{ t(`${MEDIA_EDITOR}.attachments.replace`) }}
          </md-text-button>
          <md-icon-button
            :disabled="disabled"
            :aria-label="t(`${MEDIA_EDITOR}.attachments.remove`, { name: attachment.caption || attachment.assetId })"
            @click="removeAttachment(index)"
          >
            <UIcon name="i-lucide-trash-2" />
          </md-icon-button>
        </article>
      </div>
      <p v-else class="media-editor__empty">{{ t(`${MEDIA_EDITOR}.attachments.empty`) }}</p>
    </div>

    <md-divider />

    <div class="media-editor__group">
      <div class="media-editor__heading">
        <div>
          <h4>{{ t(`${MEDIA_EDITOR}.references.heading`) }}</h4>
          <p>{{ t(`${MEDIA_EDITOR}.references.hint`) }}</p>
        </div>
      </div>
      <div v-if="editableMedia.length" class="reference-list">
        <article v-for="mediaItem in editableMedia" :key="`${mediaItem.role}-${mediaItem.id}`">
          <div>
            <strong>
              {{ mediaItem.caption || mediaItem.originalFilename || t(`${MEDIA_EDITOR}.assetFallback`, { id: mediaItem.id }) }}
            </strong>
            <span>{{ mediaItem.role }} · {{ mediaKindLabel(mediaItem.mediaKind) }} · #{{ mediaItem.id }}</span>
            <span v-if="replacementId(mediaItem.id)" class="replacement">
              {{ t(`${MEDIA_EDITOR}.willReplace`, { id: replacementId(mediaItem.id) }) }}
            </span>
          </div>
          <md-text-button v-if="replacementId(mediaItem.id)" :disabled="disabled" @click="clearReplacement(mediaItem.id)">
            {{ t(`${MEDIA_EDITOR}.references.undo`) }}
          </md-text-button>
          <md-outlined-button :disabled="disabled" @click="chooseReplacement(mediaItem)">
            <UIcon slot="icon" name="i-lucide-replace" />{{ t(`${MEDIA_EDITOR}.references.replace`) }}
          </md-outlined-button>
        </article>
      </div>
      <p v-else class="media-editor__empty">{{ t(`${MEDIA_EDITOR}.references.empty`) }}</p>
    </div>

    <p v-if="uploadMessage" class="upload-message" aria-live="polite">{{ uploadMessage }}</p>
  </section>
</template>

<style scoped>
.media-editor { border:1px solid var(--md-sys-color-outline-variant); border-radius:var(--md-sys-shape-medium); overflow:hidden; }
.media-editor__group { padding:18px; }
.media-editor__heading { display:flex; align-items:start; justify-content:space-between; gap:12px; }
.media-editor__heading h4 { margin:0; font-size:15px; font-weight:600; }
.media-editor__heading p,.media-editor__empty { margin:4px 0 0; color:var(--md-sys-color-on-surface-variant); font-size:12px; }
.attachment-actions { display:grid; grid-template-columns:minmax(180px,240px) max-content; gap:10px; align-items:center; margin-top:16px; }
.attachment-list,.reference-list { display:grid; gap:1px; margin-top:14px; background:var(--md-sys-color-outline-variant); border:1px solid var(--md-sys-color-outline-variant); }
.attachment-list article,.reference-list article { display:flex; min-width:0; align-items:center; gap:12px; padding:10px 12px; background:var(--md-sys-color-surface); }
.attachment-list article > svg { width:20px; height:20px; flex:none; color:var(--md-sys-color-primary); }
.attachment-list article > div,.reference-list article > div { min-width:0; flex:1; }
.attachment-list strong,.attachment-list span,.reference-list strong,.reference-list span { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.attachment-list span,.reference-list span { margin-top:3px; color:var(--md-sys-color-on-surface-variant); font-size:11px; }
.attachment-list .replacement,.reference-list .replacement { color:var(--md-sys-color-primary); }
.upload-message { margin:0; padding:10px 18px; color:var(--md-sys-color-on-secondary-container); background:var(--md-sys-color-secondary-container); font-size:12px; }
@media(max-width:640px){.attachment-actions{grid-template-columns:1fr}.reference-list article{align-items:flex-start;flex-wrap:wrap}.reference-list article>div{flex-basis:100%}}
</style>
