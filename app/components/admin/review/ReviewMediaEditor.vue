<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useMediaUpload } from '../../../composables/content/useMediaUpload'
import type { AdminReviewAttachmentPayload, AdminReviewMedia, AdminReviewMediaReplacementPayload } from '../../../services/admin/content'

const props = defineProps<{
  media: AdminReviewMedia[]
  attachments: AdminReviewAttachmentPayload[]
  replacements: AdminReviewMediaReplacementPayload[]
  disabled?: boolean
}>()
const emit = defineEmits<{
  'update:attachments': [value: AdminReviewAttachmentPayload[]]
  'update:replacements': [value: AdminReviewMediaReplacementPayload[]]
}>()

const fileInput = ref<HTMLInputElement | null>(null)
const uploadPurpose = ref<{ mode: 'attachment' } | { mode: 'replace'; media: AdminReviewMedia } | null>(null)
const uploadMessage = ref('')
const attachmentRole = ref<AdminReviewAttachmentPayload['role']>('ATTACHMENT')
const { createTask } = useMediaUpload()
const editableMedia = computed(() => props.media.filter(item => item.editable && !['ATTACHMENT', 'SOURCE', 'DOWNLOAD', 'PROMOTION'].includes(item.role)))
const mediaById = computed(() => new Map(props.media.map(item => [item.id, item])))

function mediaKindForFile(file: File, fallback?: string): string {
  if (fallback) return fallback
  const mime = file.type.toLowerCase()
  if (mime.startsWith('image/')) return 'IMAGE'
  if (mime.startsWith('video/')) return 'VIDEO'
  if (mime.startsWith('audio/')) return 'AUDIO'
  if (mime === 'application/pdf' || mime === 'text/plain') return 'DOCUMENT'
  if (mime === 'application/zip' || mime === 'application/x-zip-compressed' || file.name.toLowerCase().endsWith('.zip')) return 'ARCHIVE'
  return 'DOCUMENT'
}

function acceptForKind(kind?: string): string {
  if (kind === 'IMAGE') return 'image/jpeg,image/png,image/gif,image/webp'
  if (kind === 'VIDEO') return 'video/mp4,video/webm,video/ogg,video/quicktime'
  if (kind === 'AUDIO') return 'audio/mpeg,audio/mp4,audio/flac,audio/ogg,audio/wav,audio/x-wav,audio/aac'
  if (kind === 'SUBTITLE') return '.vtt,.srt,.ttml,text/plain'
  if (kind === 'LYRICS') return '.lrc,.ttml,text/plain'
  if (kind === 'ARCHIVE') return '.zip,application/zip,application/x-zip-compressed'
  if (kind === 'DOCUMENT') return '.pdf,.txt,application/pdf,text/plain'
  return '.zip,.pdf,.txt,application/zip,application/pdf,text/plain'
}

async function chooseAttachment(): Promise<void> {
  uploadPurpose.value = { mode: 'attachment' }
  uploadMessage.value = ''
  await nextTick()
  fileInput.value?.click()
}

async function chooseReplacement(media: AdminReviewMedia): Promise<void> {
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
  uploadMessage.value = `正在上传 ${file.name}…`
  try {
    const kind = mediaKindForFile(file, purpose.mode === 'replace' ? purpose.media.mediaKind : undefined)
    const task = createTask(file, kind)
    await task.start()
    const assetId = task.completion?.assetId ?? task.session?.assetId
    if (!assetId) throw new Error('上传完成但未返回素材 ID')
    if (purpose.mode === 'attachment') {
      emit('update:attachments', [...props.attachments, { assetId: String(assetId), role: attachmentRole.value, caption: file.name }])
    } else {
      emit('update:replacements', [
        ...props.replacements.filter(item => item.oldAssetId !== purpose.media.id),
        { oldAssetId: purpose.media.id, newAssetId: String(assetId) }
      ])
    }
    uploadMessage.value = `${file.name} 已上传，保存修订后生效`
  } catch (error) {
    uploadMessage.value = error instanceof Error ? error.message : '文件上传失败'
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

function roleLabel(role: string): string {
  return ({ ATTACHMENT: '普通附件', SOURCE: '来源材料', DOWNLOAD: '下载资源', PROMOTION: '宣传材料' } as Record<string, string>)[role] ?? role
}

function mediaKindLabel(kind: string): string {
  return ({ IMAGE: '图片', VIDEO: '视频', AUDIO: '音频', SUBTITLE: '字幕', LYRICS: '歌词', ARCHIVE: '压缩包', DOCUMENT: '文档' } as Record<string, string>)[kind] ?? kind
}
</script>

<!-- Material Web components use native named icon slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section class="media-editor">
    <input ref="fileInput" class="sr-only" type="file" :accept="acceptForKind(uploadPurpose?.mode === 'replace' ? uploadPurpose.media.mediaKind : undefined)" @change="uploadSelected">

    <div class="media-editor__group">
      <div class="media-editor__heading"><div><h4>文章附件</h4><p>添加说明文件、来源材料或下载资源。</p></div></div>
      <div class="attachment-actions">
        <md-outlined-select label="附件用途" :value="attachmentRole" @change="attachmentRole = valueFromEvent($event) as AdminReviewAttachmentPayload['role']">
          <md-select-option value="ATTACHMENT" headline="普通附件" />
          <md-select-option value="SOURCE" headline="来源材料" />
          <md-select-option value="DOWNLOAD" headline="下载资源" />
          <md-select-option value="PROMOTION" headline="宣传材料" />
        </md-outlined-select>
        <md-outlined-button :disabled="disabled" @click="chooseAttachment"><UIcon slot="icon" name="i-lucide-paperclip" />新增附件</md-outlined-button>
      </div>
      <div v-if="attachments.length" class="attachment-list">
        <article v-for="(attachment, index) in attachments" :key="`${attachment.assetId}-${index}`">
          <UIcon name="i-lucide-file-check-2" /><div><strong>{{ attachment.caption || `素材 #${attachment.assetId}` }}</strong><span>{{ roleLabel(attachment.role) }} · 素材 #{{ attachment.assetId }}</span><span v-if="replacementId(attachment.assetId)" class="replacement">将替换为素材 #{{ replacementId(attachment.assetId) }}</span></div>
          <md-text-button v-if="mediaById.has(attachment.assetId)" :disabled="disabled" @click="chooseAttachmentReplacement(attachment.assetId)">更换附件</md-text-button>
          <md-icon-button :disabled="disabled" :aria-label="`移除 ${attachment.caption || attachment.assetId}`" @click="removeAttachment(index)"><UIcon name="i-lucide-trash-2" /></md-icon-button>
        </article>
      </div>
      <p v-else class="media-editor__empty">暂无可编辑附件。原有主媒体不会在这里被删除。</p>
    </div>

    <md-divider />

    <div class="media-editor__group">
      <div class="media-editor__heading"><div><h4>媒体引用</h4><p>更换视频、音频、图片、字幕、歌词或游戏包；新文件必须与原文件类型一致。</p></div></div>
      <div v-if="editableMedia.length" class="reference-list">
        <article v-for="mediaItem in editableMedia" :key="`${mediaItem.role}-${mediaItem.id}`">
          <div><strong>{{ mediaItem.caption || mediaItem.originalFilename || `素材 #${mediaItem.id}` }}</strong><span>{{ mediaItem.role }} · {{ mediaKindLabel(mediaItem.mediaKind) }} · #{{ mediaItem.id }}</span><span v-if="replacementId(mediaItem.id)" class="replacement">将替换为素材 #{{ replacementId(mediaItem.id) }}</span></div>
          <md-text-button v-if="replacementId(mediaItem.id)" :disabled="disabled" @click="clearReplacement(mediaItem.id)">撤销</md-text-button>
          <md-outlined-button :disabled="disabled" @click="chooseReplacement(mediaItem)"><UIcon slot="icon" name="i-lucide-replace" />更换文件</md-outlined-button>
        </article>
      </div>
      <p v-else class="media-editor__empty">该稿件没有可替换的媒体引用。</p>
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
