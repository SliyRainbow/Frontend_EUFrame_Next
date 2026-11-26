<script setup lang="ts">
/**
 * 审核员修订中的下载资源与权限控制面板：
 * 与前台创作端 `ArticleDownloadSettings` 及 `GameReleaseCard` 保持能力对齐，支持：
 * 1. 小说电子书导出权限（允许下载 / 禁止下载 / 登录后下载 / 评论后下载 / 有效通行证可下载）；
 * 2. 游戏各发行版本外部网盘链接的独立下载门槛配置；
 * 3. 站内主媒体资源及独立附加下载文件的逐项或批量下载权限调整，以及新增/移除独立下载附件。
 */
import { computed, nextTick, ref } from 'vue'
import { useI18n } from '#imports'
import { useMediaUpload } from '../../../composables/content/useMediaUpload'
import { useUploadPolicy } from '../../../composables/system/useUploadPolicy'
import type { ContentArticleType } from '../../../features/content/model/content-article'
import { DOWNLOAD_POLICIES, isDownloadPolicy, type DownloadPolicy } from '../../../features/content/model/content-download-settings'
import type { UploadCategoryKey } from '../../../types/system'
import { resolveErrorMessage } from '../../../utils/error-message'
import { fileExtension } from '../../../utils/upload-policy'

export interface ModeratorDownloadResourceItem {
  assetId: string
  filename: string
  roleLabel: string
  policy: DownloadPolicy
  attached: boolean
}

export interface ModeratorGameLinkItem {
  linkId: string
  releaseName: string
  label: string
  host: string
  downloadPolicy: DownloadPolicy
}

const COLLAPSE_LIMIT = 6
const DOWNLOAD_UPLOAD_CATEGORIES: UploadCategoryKey[] = ['archive', 'document', 'video', 'audio', 'image', 'subtitle', 'lyrics']

const props = withDefaults(defineProps<{
  articleType: ContentArticleType
  resources: ModeratorDownloadResourceItem[]
  ebookPolicy: DownloadPolicy
  gameLinks: ModeratorGameLinkItem[]
  disabled?: boolean
}>(), {
  disabled: false
})

const emit = defineEmits<{
  'update:resources': [value: ModeratorDownloadResourceItem[]]
  'update:ebookPolicy': [value: DownloadPolicy]
  'update:gameLinks': [value: ModeratorGameLinkItem[]]
}>()

const DOWNLOAD_EDITOR = 'admin.content.review.downloadEditor'
const { t } = useI18n()
const { createTask } = useMediaUpload()
const uploadPolicy = useUploadPolicy()

const fileInput = ref<HTMLInputElement | null>(null)
const batchPolicy = ref<DownloadPolicy>('ALLOW')
const resourcesExpanded = ref(false)
const uploadMessage = ref('')

const policyOptions = computed(() => DOWNLOAD_POLICIES.map(value => ({
  value,
  label: t(`download.settings.policies.${value}`)
})))

const totalConfigurableCount = computed(() => (
  props.resources.length
  + props.gameLinks.length
  + (props.articleType === 'LITERATURE' ? 1 : 0)
))

const showBatchControls = computed(() => (props.resources.length + props.gameLinks.length) > 1)
const visibleResources = computed(() => (
  resourcesExpanded.value ? props.resources : props.resources.slice(0, COLLAPSE_LIMIT)
))
const hasCollapsibleResources = computed(() => props.resources.length > COLLAPSE_LIMIT)

const acceptExtensions = computed(() => (
  DOWNLOAD_UPLOAD_CATEGORIES.map(category => uploadPolicy.accept(category)).filter(Boolean).join(',')
))

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function onEbookPolicyChange(event: Event) {
  const next = valueFromEvent(event)
  if (isDownloadPolicy(next)) {
    emit('update:ebookPolicy', next)
  }
}

function onResourcePolicyChange(assetId: string, event: Event) {
  const next = valueFromEvent(event)
  if (!isDownloadPolicy(next)) return
  emit('update:resources', props.resources.map(item => (
    item.assetId === assetId ? { ...item, policy: next } : item
  )))
}

function onLinkPolicyChange(linkId: string, event: Event) {
  const next = valueFromEvent(event)
  if (!isDownloadPolicy(next)) return
  emit('update:gameLinks', props.gameLinks.map(link => (
    link.linkId === linkId ? { ...link, downloadPolicy: next } : link
  )))
}

function applyBatchPolicy() {
  const policy = batchPolicy.value
  if (props.resources.length) {
    emit('update:resources', props.resources.map(item => ({ ...item, policy })))
  }
  if (props.gameLinks.length) {
    emit('update:gameLinks', props.gameLinks.map(link => ({ ...link, downloadPolicy: policy })))
  }
}

function removeAttachedResource(assetId: string) {
  emit('update:resources', props.resources.filter(item => item.assetId !== assetId))
}

function resolveUploadCategory(file: File): UploadCategoryKey | null {
  const extension = fileExtension(file.name)
  return DOWNLOAD_UPLOAD_CATEGORIES.find(category => uploadPolicy.rule(category).extensions.includes(extension)) ?? null
}

async function chooseDownloadAttachment() {
  uploadMessage.value = ''
  await nextTick()
  fileInput.value?.click()
}

async function onUploadSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  const category = resolveUploadCategory(file)
  const problem = category
    ? uploadPolicy.problem(file, category)
    : t('admin.content.review.mediaEditor.upload.unsupported', { name: file.name })
  if (!category || problem) {
    uploadMessage.value = problem
    return
  }

  uploadMessage.value = t('admin.content.review.mediaEditor.upload.uploading', { name: file.name })
  try {
    const task = createTask(file, category.toUpperCase())
    await task.start()
    const rawId = task.completion?.assetId ?? task.session?.assetId
    if (!rawId) throw new Error(t('admin.content.review.mediaEditor.upload.missingAsset'))
    const assetId = String(rawId)
    if (!props.resources.some(item => item.assetId === assetId)) {
      emit('update:resources', [
        ...props.resources,
        {
          assetId,
          filename: file.name,
          roleLabel: t('download.settings.attachments'),
          policy: 'ALLOW',
          attached: true
        }
      ])
    }
    uploadMessage.value = t('admin.content.review.mediaEditor.upload.done', { name: file.name })
  } catch (error) {
    uploadMessage.value = resolveErrorMessage(error, t, 'admin.content.review.mediaEditor.upload.failed')
  }
}
</script>

<!-- Material Web components use native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section class="download-editor" data-testid="review-download-editor">
    <input ref="fileInput" class="sr-only" type="file" :accept="acceptExtensions" @change="onUploadSelected">

    <!-- 顶部快捷操作栏：新增独立下载附件 + 多资源批量设置门槛 -->
    <div class="download-editor__toolbar">
      <md-outlined-button data-testid="review-download-add-file" :disabled="disabled" @click="chooseDownloadAttachment">
        <UIcon slot="icon" name="i-lucide-file-plus-2" class="size-4" />
        {{ t('download.settings.add') }}
      </md-outlined-button>

      <div v-if="showBatchControls" class="download-editor__batch">
        <md-outlined-select
          class="download-editor__batch-select"
          data-testid="review-download-batch-select"
          menu-positioning="fixed"
          :label="t(`${DOWNLOAD_EDITOR}.batchLabel`)"
          :value="batchPolicy"
          :disabled="disabled"
          @change="batchPolicy = valueFromEvent($event) as DownloadPolicy"
        >
          <md-select-option
            v-for="option in policyOptions"
            :key="option.value"
            :value="option.value"
            :display-text="option.label"
          >
            <div slot="headline">{{ option.label }}</div>
          </md-select-option>
        </md-outlined-select>
        <md-text-button data-testid="review-download-batch-apply" :disabled="disabled" @click="applyBatchPolicy">
          {{ t(`${DOWNLOAD_EDITOR}.batchApply`) }}
        </md-text-button>
      </div>
    </div>

    <!-- 文学专属：整书电子书导出权限 -->
    <div v-if="articleType === 'LITERATURE'" class="download-editor__group">
      <div class="download-item download-item--featured">
        <div class="download-item__info">
          <span class="download-item__icon"><UIcon name="i-lucide-book-down" class="size-4" /></span>
          <div class="min-w-0">
            <strong>{{ t('download.groups.ebook') }}</strong>
            <p>{{ t(`${DOWNLOAD_EDITOR}.ebookHint`) }}</p>
          </div>
        </div>
        <md-outlined-select
          class="download-item__select"
          data-testid="review-download-ebook-policy"
          menu-positioning="fixed"
          :label="t('download.settings.permission')"
          :value="ebookPolicy"
          :disabled="disabled"
          @change="onEbookPolicyChange"
        >
          <md-select-option
            v-for="option in policyOptions"
            :key="option.value"
            :value="option.value"
            :display-text="option.label"
          >
            <div slot="headline">{{ option.label }}</div>
          </md-select-option>
        </md-outlined-select>
      </div>
    </div>

    <!-- 游戏专属：各发行版本外部网盘链接下载门槛 -->
    <div v-if="articleType === 'GAME' && gameLinks.length" class="download-editor__group">
      <div class="download-editor__subhead">
        <h4>{{ t(`${DOWNLOAD_EDITOR}.linksHeading`) }}</h4>
        <span>{{ gameLinks.length }}</span>
      </div>
      <div class="download-grid">
        <article
          v-for="link in gameLinks"
          :key="link.linkId"
          class="download-item"
        >
          <div class="download-item__info">
            <span class="download-item__icon download-item__icon--link"><UIcon name="i-lucide-link" class="size-4" /></span>
            <div class="min-w-0 flex-1">
              <strong :title="link.label">{{ link.label }}</strong>
              <p>{{ [link.releaseName, link.host].filter(Boolean).join(' · ') }}</p>
            </div>
          </div>
          <md-outlined-select
            class="download-item__select"
            :data-testid="`review-download-link-${link.linkId}`"
            menu-positioning="fixed"
            :label="t('download.settings.permission')"
            :value="link.downloadPolicy"
            :disabled="disabled"
            @change="onLinkPolicyChange(link.linkId, $event)"
          >
            <md-select-option
              v-for="option in policyOptions"
              :key="option.value"
              :value="option.value"
              :display-text="option.label"
            >
              <div slot="headline">{{ option.label }}</div>
            </md-select-option>
          </md-outlined-select>
        </article>
      </div>
    </div>

    <!-- 站内资源文件与独立附加下载文件权限 -->
    <div v-if="resources.length" class="download-editor__group">
      <div class="download-editor__subhead">
        <h4>{{ t(`${DOWNLOAD_EDITOR}.filesHeading`) }}</h4>
        <span>{{ resources.length }}</span>
      </div>

      <div class="download-grid">
        <article
          v-for="item in visibleResources"
          :key="item.assetId"
          class="download-item"
          :data-testid="`review-download-row-${item.assetId}`"
        >
          <div class="download-item__info">
            <span class="download-item__icon"><UIcon :name="item.attached ? 'i-lucide-paperclip' : 'i-lucide-file-down'" class="size-4" /></span>
            <div class="min-w-0 flex-1">
              <strong :title="item.filename">{{ item.filename }}</strong>
              <p>{{ item.roleLabel }} · #{{ item.assetId }}</p>
            </div>
            <md-icon-button
              v-if="item.attached"
              :disabled="disabled"
              :aria-label="t('download.settings.remove')"
              @click="removeAttachedResource(item.assetId)"
            >
              <UIcon name="i-lucide-trash-2" class="size-4" />
            </md-icon-button>
          </div>
          <md-outlined-select
            class="download-item__select"
            :data-testid="`review-download-asset-${item.assetId}`"
            menu-positioning="fixed"
            :label="t('download.settings.permission')"
            :value="item.policy"
            :disabled="disabled"
            @change="onResourcePolicyChange(item.assetId, $event)"
          >
            <md-select-option
              v-for="option in policyOptions"
              :key="option.value"
              :value="option.value"
              :display-text="option.label"
            >
              <div slot="headline">{{ option.label }}</div>
            </md-select-option>
          </md-outlined-select>
        </article>
      </div>

      <div v-if="hasCollapsibleResources" class="mt-2.5 flex justify-center">
        <md-text-button class="download-collapse-toggle" @click="resourcesExpanded = !resourcesExpanded">
          <UIcon slot="icon" :name="resourcesExpanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'" class="size-4" />
          {{ resourcesExpanded ? t(`${DOWNLOAD_EDITOR}.collapse`) : t(`${DOWNLOAD_EDITOR}.expandAll`, { count: resources.length }) }}
        </md-text-button>
      </div>
    </div>

    <p v-if="totalConfigurableCount === 0" class="download-editor__empty">
      {{ t(`${DOWNLOAD_EDITOR}.empty`) }}
    </p>

    <p v-if="uploadMessage" class="download-editor__message" aria-live="polite">{{ uploadMessage }}</p>
  </section>
</template>

<style scoped>
.download-editor {
  display: grid;
  gap: 16px;
}

.download-editor__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.download-editor__batch {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.download-editor__batch-select {
  min-width: 200px;
}

.download-editor__group {
  display: grid;
  gap: 10px;
}

.download-editor__subhead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.download-editor__subhead h4 {
  margin: 0;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--md-sys-color-on-surface);
}

.download-editor__subhead span {
  border-radius: 9999px;
  padding: 2px 9px;
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.download-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 10px;
}

.download-item {
  display: grid;
  min-width: 0;
  gap: 10px;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 65%, transparent);
  background: var(--md-sys-color-surface-container-low);
}

.download-item--featured {
  grid-template-columns: minmax(0, 1fr) 220px;
  align-items: center;
}

.download-item__info {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 10px;
}

.download-item__icon {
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

.download-item__icon--link {
  color: var(--md-sys-color-tertiary);
  background: color-mix(in srgb, var(--md-sys-color-tertiary) 12%, transparent);
}

.download-item__info strong,
.download-item__info p {
  display: block;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.download-item__info strong {
  font-size: 13px;
  font-weight: 600;
}

.download-item__info p {
  margin-top: 2px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 11.5px;
}

.download-item__select {
  width: 100%;
}

.download-collapse-toggle {
  --md-text-button-container-height: 36px;
  --md-text-button-label-text-size: 12.5px;
}

.download-editor__empty {
  margin: 0;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 12px;
}

.download-editor__message {
  margin: 0;
  padding: 10px 14px;
  border-radius: 12px;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
  font-size: 12px;
  font-weight: 500;
}

@media (max-width: 640px) {
  .download-item--featured {
    grid-template-columns: 1fr;
  }
}
</style>
