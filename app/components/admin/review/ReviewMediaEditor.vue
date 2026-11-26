<script setup lang="ts">
/**
 * 审核员修订中的附件与媒体引用编辑器：
 * 支持按指定用途上传新增附件，以及按同类型约束替换既有媒体引用。
 * 当稿件引用素材较多时提供用途分组与折叠展示，避免长列表遮挡正文修订区。
 */
import { computed, nextTick, ref } from 'vue'
import { useI18n } from '#imports'
import { useMediaUpload } from '../../../composables/content/useMediaUpload'
import { useUploadPolicy } from '../../../composables/system/useUploadPolicy'
import type { UploadCategoryKey } from '../../../types/system'
import { fileExtension, uploadCategoryOfMediaKind } from '../../../utils/upload-policy'
import type { ReviewMediaItem } from '../../../features/content/model/content-review'
import type { ModeratorAttachmentPayload, ModeratorMediaReplacementPayload } from '../../../features/content/api/content-review'
import { resolveErrorMessage } from '../../../utils/error-message'

const REFERENCE_COLLAPSE_LIMIT = 6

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
/** 附件用途枚举，同时用于区分附件与可替换主媒体引用 */
const ATTACHMENT_ROLES: ModeratorAttachmentPayload['role'][] = ['ATTACHMENT', 'SOURCE', 'DOWNLOAD', 'PROMOTION']
/** 新增附件允许匹配的上传策略类别 */
const ATTACHMENT_CATEGORIES: UploadCategoryKey[] = ['document', 'archive', 'image', 'video', 'audio']

const { t, te } = useI18n()
const fileInput = ref<HTMLInputElement | null>(null)
const uploadPurpose = ref<{ mode: 'attachment' } | { mode: 'replace'; media: ReviewMediaItem } | null>(null)
const uploadMessage = ref('')
const attachmentRole = ref<ModeratorAttachmentPayload['role']>('ATTACHMENT')
const attachmentsExpanded = ref(false)
const activeReferenceRole = ref<string>('ALL')
const referencesExpanded = ref(false)
const brokenThumbs = ref<Record<string, boolean>>({})

const { createTask } = useMediaUpload()
const uploadPolicy = useUploadPolicy()

const visibleAttachments = computed(() => attachmentsExpanded.value
  ? props.attachments.map((attachment, index) => ({ attachment, index }))
  : props.attachments.slice(0, REFERENCE_COLLAPSE_LIMIT).map((attachment, index) => ({ attachment, index })))
const hasCollapsibleAttachments = computed(() => props.attachments.length > REFERENCE_COLLAPSE_LIMIT)

const editableMedia = computed(() => props.media.filter(item =>
  item.editable && !ATTACHMENT_ROLES.includes(item.role as ModeratorAttachmentPayload['role'])))
const mediaById = computed(() => new Map(props.media.map(item => [item.id, item])))

const referenceRoleGroups = computed(() => {
  const counts = new Map<string, number>()
  for (const item of editableMedia.value) {
    counts.set(item.role, (counts.get(item.role) ?? 0) + 1)
  }
  return [...counts.entries()].map(([role, count]) => ({
    role,
    label: roleLabel(role),
    count
  }))
})

const filteredEditableMedia = computed(() => {
  const base = activeReferenceRole.value === 'ALL'
    ? editableMedia.value
    : editableMedia.value.filter(item => item.role === activeReferenceRole.value)
  // 已标记待替换的条目始终置顶展示，防止折叠后遗漏待提交改动
  return [...base].sort((a, b) => {
    const aReplaced = replacementId(a.id) ? 0 : 1
    const bReplaced = replacementId(b.id) ? 0 : 1
    return aReplaced - bReplaced
  })
})

const visibleEditableMedia = computed(() => referencesExpanded.value
  ? filteredEditableMedia.value
  : filteredEditableMedia.value.slice(0, REFERENCE_COLLAPSE_LIMIT))

const hasCollapsibleReferences = computed(() => filteredEditableMedia.value.length > REFERENCE_COLLAPSE_LIMIT)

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

function translateEnum(group: 'role' | 'kind', value: string): string {
  const key = `${MEDIA_EDITOR}.${group}.${value}`
  return te(key) ? t(key) : value
}

function roleLabel(role: string): string {
  const editorKey = `${MEDIA_EDITOR}.role.${role}`
  if (te(editorKey)) return t(editorKey)
  const inspectorKey = `admin.content.review.inspector.roles.${role}`
  return te(inspectorKey) ? t(inspectorKey) : role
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

    <!-- 文章附件管理 -->
    <div class="media-editor__group">
      <div class="media-editor__heading">
        <div>
          <h4>{{ t(`${MEDIA_EDITOR}.attachments.heading`) }}</h4>
          <p>{{ t(`${MEDIA_EDITOR}.attachments.hint`) }}</p>
        </div>
        <span v-if="attachments.length" class="media-editor__count">{{ attachments.length }}</span>
      </div>

      <div class="attachment-actions">
        <md-outlined-select
          data-testid="review-attachment-role-select"
          menu-positioning="fixed"
          :label="t(`${MEDIA_EDITOR}.attachments.role`)"
          :value="attachmentRole"
          @change="attachmentRole = valueFromEvent($event) as ModeratorAttachmentPayload['role']"
        >
          <md-select-option
            v-for="role in ATTACHMENT_ROLES"
            :key="role"
            :value="role"
            :display-text="t(`${MEDIA_EDITOR}.role.${role}`)"
          >
            <div slot="headline">{{ t(`${MEDIA_EDITOR}.role.${role}`) }}</div>
          </md-select-option>
        </md-outlined-select>

        <md-outlined-button :disabled="disabled" @click="chooseAttachment">
          <UIcon slot="icon" name="i-lucide-paperclip" />{{ t(`${MEDIA_EDITOR}.attachments.add`) }}
        </md-outlined-button>
      </div>

      <template v-if="attachments.length">
        <div class="attachment-list">
          <article v-for="{ attachment, index } in visibleAttachments" :key="`${attachment.assetId}-${index}`">
            <div class="media-item__icon"><UIcon name="i-lucide-file-check-2" class="size-4" /></div>
            <div class="min-w-0 flex-1">
              <strong class="media-item__title">{{ attachment.caption || t(`${MEDIA_EDITOR}.assetFallback`, { id: attachment.assetId }) }}</strong>
              <p class="media-item__meta">{{ roleLabel(attachment.role) }} · {{ t(`${MEDIA_EDITOR}.assetFallback`, { id: attachment.assetId }) }}</p>
              <p v-if="replacementId(attachment.assetId)" class="media-item__meta replacement">
                {{ t(`${MEDIA_EDITOR}.willReplace`, { id: replacementId(attachment.assetId) }) }}
              </p>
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
              <UIcon name="i-lucide-trash-2" class="size-4" />
            </md-icon-button>
          </article>
        </div>

        <div v-if="hasCollapsibleAttachments" class="mt-2.5 flex justify-center">
          <md-text-button class="reference-collapse-toggle" @click="attachmentsExpanded = !attachmentsExpanded">
            <UIcon slot="icon" :name="attachmentsExpanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'" class="size-4" />
            {{ attachmentsExpanded ? t(`${MEDIA_EDITOR}.attachments.collapse`) : t(`${MEDIA_EDITOR}.attachments.expandAll`, { count: attachments.length }) }}
          </md-text-button>
        </div>
      </template>
      <p v-else class="media-editor__empty">{{ t(`${MEDIA_EDITOR}.attachments.empty`) }}</p>
    </div>

    <!-- 媒体引用替换 -->
    <div class="media-editor__group media-editor__group--divided">
      <div class="media-editor__heading">
        <div>
          <h4>{{ t(`${MEDIA_EDITOR}.references.heading`) }}</h4>
          <p>{{ t(`${MEDIA_EDITOR}.references.hint`) }}</p>
        </div>
        <span v-if="editableMedia.length" class="media-editor__count">{{ editableMedia.length }}</span>
      </div>

      <md-chip-set v-if="referenceRoleGroups.length > 1" class="reference-role-pills">
        <md-filter-chip
          :label="`${t('admin.content.review.inspector.media.allRoles')} ${editableMedia.length}`"
          :selected="activeReferenceRole === 'ALL' || undefined"
          @click.prevent="activeReferenceRole = 'ALL'; referencesExpanded = false"
        />
        <md-filter-chip
          v-for="group in referenceRoleGroups"
          :key="group.role"
          :label="`${group.label} ${group.count}`"
          :selected="activeReferenceRole === group.role || undefined"
          @click.prevent="activeReferenceRole = group.role; referencesExpanded = false"
        />
      </md-chip-set>

      <template v-if="filteredEditableMedia.length">
        <div class="reference-list">
          <article v-for="mediaItem in visibleEditableMedia" :key="`${mediaItem.role}-${mediaItem.id}`">
            <img
              v-if="mediaItem.mediaKind === 'IMAGE' && mediaItem.previewUrl && !brokenThumbs[mediaItem.id]"
              loading="lazy"
              decoding="async"
              :src="mediaItem.previewUrl"
              alt=""
              class="media-item__thumb"
              @error="brokenThumbs[mediaItem.id] = true"
            >
            <div v-else class="media-item__icon"><UIcon :name="mediaItem.mediaKind === 'IMAGE' ? 'i-lucide-image' : 'i-lucide-file'" class="size-4" /></div>
            <div class="min-w-0 flex-1">
              <strong class="media-item__title">
                {{ mediaItem.caption || mediaItem.originalFilename || t(`${MEDIA_EDITOR}.assetFallback`, { id: mediaItem.id }) }}
              </strong>
              <p class="media-item__meta">{{ roleLabel(mediaItem.role) }} · {{ mediaKindLabel(mediaItem.mediaKind) }} · #{{ mediaItem.id }}</p>
              <p v-if="replacementId(mediaItem.id)" class="media-item__meta replacement">
                {{ t(`${MEDIA_EDITOR}.willReplace`, { id: replacementId(mediaItem.id) }) }}
              </p>
            </div>
            <md-text-button v-if="replacementId(mediaItem.id)" :disabled="disabled" @click="clearReplacement(mediaItem.id)">
              {{ t(`${MEDIA_EDITOR}.references.undo`) }}
            </md-text-button>
            <md-outlined-button :disabled="disabled" @click="chooseReplacement(mediaItem)">
              <UIcon slot="icon" name="i-lucide-replace" />{{ t(`${MEDIA_EDITOR}.references.replace`) }}
            </md-outlined-button>
          </article>
        </div>

        <div v-if="hasCollapsibleReferences" class="mt-2.5 flex justify-center">
          <md-text-button class="reference-collapse-toggle" @click="referencesExpanded = !referencesExpanded">
            <UIcon slot="icon" :name="referencesExpanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'" class="size-4" />
            {{ referencesExpanded ? t(`${MEDIA_EDITOR}.references.collapse`) : t(`${MEDIA_EDITOR}.references.expandAll`, { count: filteredEditableMedia.length }) }}
          </md-text-button>
        </div>
      </template>
      <p v-else class="media-editor__empty">{{ t(`${MEDIA_EDITOR}.references.empty`) }}</p>
    </div>

    <p v-if="uploadMessage" class="upload-message" aria-live="polite">{{ uploadMessage }}</p>
  </section>
</template>

<style scoped>
.media-editor {
  display: grid;
  gap: 20px;
}

.media-editor__group {
  padding: 0;
}

.media-editor__group--divided {
  padding-top: 20px;
  border-top: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 70%, transparent);
}

.media-editor__heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.media-editor__heading h4 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
}

.media-editor__heading p,
.media-editor__empty {
  margin: 4px 0 0;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 12px;
  line-height: 1.5;
}

.media-editor__count {
  border-radius: 9999px;
  padding: 2px 9px;
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.attachment-actions {
  display: grid;
  grid-template-columns: minmax(200px, 260px) max-content;
  gap: 12px;
  align-items: center;
  margin-top: 14px;
}

.reference-role-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 12px;
  --md-filter-chip-container-height: 30px;
  --md-filter-chip-container-shape: 9999px;
  --md-filter-chip-label-text-size: 12px;
}

.reference-collapse-toggle {
  --md-text-button-container-height: 36px;
  --md-text-button-label-text-size: 12.5px;
}

.attachment-list,
.reference-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 10px;
  margin-top: 14px;
}

.attachment-list article,
.reference-list article {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 65%, transparent);
  background: var(--md-sys-color-surface-container-low);
}

.media-item__icon {
  display: inline-flex;
  width: 34px;
  height: 34px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  color: var(--md-sys-color-primary);
  background: color-mix(in srgb, var(--md-sys-color-primary) 10%, transparent);
}

.media-item__thumb {
  width: 48px;
  height: 36px;
  flex: none;
  border-radius: 8px;
  object-fit: cover;
  background: var(--md-sys-color-surface-container);
}

.media-item__title,
.media-item__meta {
  display: block;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.media-item__title {
  font-size: 13px;
  font-weight: 600;
}

.media-item__meta {
  margin-top: 2px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11.5px;
}

.media-item__meta.replacement {
  color: var(--md-sys-color-primary);
  font-weight: 600;
}

.upload-message {
  margin: 0;
  padding: 10px 14px;
  border-radius: 12px;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
  font-size: 12px;
  font-weight: 500;
}

@media (max-width: 640px) {
  .attachment-actions {
    grid-template-columns: 1fr;
  }
  .reference-list article {
    align-items: flex-start;
    flex-wrap: wrap;
  }
  .reference-list article > div {
    flex-basis: 100%;
  }
}
</style>
