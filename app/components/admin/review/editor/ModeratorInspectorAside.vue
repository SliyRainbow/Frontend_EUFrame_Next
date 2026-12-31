<script setup lang="ts">
/**
 * 审核员原位修订工作区 — 右侧属性检查器侧栏（MDUI 2 Inspector 架构）：
 * 1. 修订说明与变更摘要卡（置顶）：展示稿件类型/原作者上下文、实时改动项胶囊、未满足保存条件提示、必填修订说明与保存/取消动作；
 * 2. 作品封面卡：16:9 预览舞台 + 「媒体库选图 / 本地上传 / 移除封面」三联标准交互（替代原先无上传按钮且平铺撑爆侧栏的旧单选网格）；
 * 3. 公开范围与分级卡：收纳可见范围、内容分级及图集展示版式，把左主栏标题宽度完整释放给内容创作；
 * 4. 作品分类与标签卡：父子分类按层级分组呈现，标签输入配备显式添加按钮与容量计数，兼顾桌面与移动端触控体验。
 */
import { computed, inject, ref } from 'vue'
import { useI18n } from '#imports'
import ModeratorCoverField from './ModeratorCoverField.vue'
import ModeratorRevisionNote from './ModeratorRevisionNote.vue'
import { useModeratorAssetUpload } from '../../../../composables/admin/useModeratorAssetUpload'
import { MODERATOR_MEDIA_PICKER_KEY } from '../../../../composables/admin/useModeratorMediaLibrary'
import type { ContentTaxonomyTerm } from '../../../../features/content/api/taxonomy'
import type { ContentArticleDetail, ContentArticleType } from '../../../../features/content/model/article'
import { textOf } from '../../../../utils/controlValue'

type GalleryLayoutStyle = 'MASONRY' | 'GRID' | 'SLIDESHOW'

interface TaxonomySection {
  key: string
  heading: string | null
  rootTerm: ContentTaxonomyTerm | null
  terms: ContentTaxonomyTerm[]
}

const MAX_TAGS = 30
const EDITOR = 'admin.content.review.moderatorEditor'
const RATING_VALUES: ReadonlyArray<ContentArticleDetail['rating']> = ['GENERAL', 'TEEN', 'ADULT']
const VISIBILITY_VALUES: ReadonlyArray<ContentArticleDetail['visibility']> = ['PUBLIC', 'MEMBERS_ONLY', 'PRIVATE', 'UNLISTED']
const GALLERY_LAYOUTS: ReadonlyArray<GalleryLayoutStyle> = ['MASONRY', 'GRID', 'SLIDESHOW']

const props = withDefaults(defineProps<{
  articleType: ContentArticleType
  authorName: string
  editingPendingRevision?: boolean
  coverAssetId: string | null
  coverPreviewUrl: string | null
  coverFilename: string | null
  visibility: ContentArticleDetail['visibility']
  rating: ContentArticleDetail['rating']
  galleryLayout: GalleryLayoutStyle
  taxonomyTerms: ContentTaxonomyTerm[]
  selectedTermIds: string[]
  tags: string[]
  note: string
  changedFields: string[]
  saveBlockReason: string
  canSave: boolean
  busy?: boolean
}>(), {
  editingPendingRevision: false,
  busy: false
})

const emit = defineEmits<{
  'update:coverAssetId': [assetId: string | null]
  'update:visibility': [visibility: ContentArticleDetail['visibility']]
  'update:rating': [rating: ContentArticleDetail['rating']]
  'update:galleryLayout': [layout: GalleryLayoutStyle]
  'toggle-term': [termId: string]
  'update:tags': [tags: string[]]
  'update:note': [note: string]
  'asset-uploaded': [asset: { assetId: string, filename: string, previewUrl?: string }]
  'cancel': []
  'save': []
}>()

const { t, locale } = useI18n()
const { fileInput, acceptAttribute, uploading, uploadMessage, pickAndUpload, onFileSelected } = useModeratorAssetUpload()
const mediaPicker = inject(MODERATOR_MEDIA_PICKER_KEY, null)
const tagInput = ref('')
const revisionNote = ref<InstanceType<typeof ModeratorRevisionNote> | null>(null)
const changeLabels = computed(() => props.changedFields.map(field => t(`${EDITOR}.inspector.changedFields.${field}`)))

const ratingOptions = computed(() => RATING_VALUES.map(value => ({
  value,
  label: t(`creator.rating.${value}`)
})))

const visibilityOptions = computed(() => VISIBILITY_VALUES.map(value => ({
  value,
  label: t(`creator.visibility.${value}`)
})))

const galleryLayoutOptions = computed(() => GALLERY_LAYOUTS.map(value => ({
  value,
  label: t(`creator.gallery.layouts.${value}`)
})))

function termLabel(term: ContentTaxonomyTerm): string {
  return locale.value.startsWith('zh') ? term.nameZh : term.nameEn || term.nameZh
}

const taxonomySections = computed<TaxonomySection[]>(() => {
  const list = props.taxonomyTerms
  if (!list.length) return []
  const byId = new Map(list.map(item => [item.id, item]))
  const roots = list.filter(item => !item.parentId || !byId.has(item.parentId))
  const childrenMap = new Map<string, ContentTaxonomyTerm[]>()
  for (const item of list) {
    if (item.parentId && byId.has(item.parentId)) {
      const children = childrenMap.get(item.parentId) ?? []
      children.push(item)
      childrenMap.set(item.parentId, children)
    }
  }
  const hasAnyHierarchy = childrenMap.size > 0
  if (!hasAnyHierarchy) {
    return [{
      key: 'flat',
      heading: null,
      rootTerm: null,
      terms: roots
    }]
  }

  const sections: TaxonomySection[] = []
  const standaloneRoots: ContentTaxonomyTerm[] = []
  for (const root of roots) {
    const children = childrenMap.get(root.id) ?? []
    if (children.length > 0) {
      sections.push({
        key: `group-${root.id}`,
        heading: termLabel(root),
        rootTerm: root,
        terms: children
      })
    } else {
      standaloneRoots.push(root)
    }
  }
  if (standaloneRoots.length > 0) {
    sections.unshift({
      key: 'standalone-roots',
      heading: sections.length > 0 ? t(`${EDITOR}.inspector.generalCategoryGroup`) : null,
      rootTerm: null,
      terms: standaloneRoots
    })
  }
  return sections
})

function uploadNewCover() {
  void pickAndUpload(['image'], (uploaded) => {
    emit('asset-uploaded', uploaded)
    emit('update:coverAssetId', uploaded.assetId)
  })
}

function pickCoverFromLibrary() {
  mediaPicker?.pickSingle({
    kinds: ['IMAGE'],
    usedIds: props.coverAssetId ? [props.coverAssetId] : [],
    title: t(`${EDITOR}.cover.heading`),
    onSelect: (picked) => {
      emit('asset-uploaded', picked)
      emit('update:coverAssetId', picked.assetId)
    }
  })
}

function addTags() {
  const additions = tagInput.value.split(/[,，\n]/).map(tag => tag.trim().replace(/^#+/, '')).filter(Boolean)
  if (!additions.length) {
    tagInput.value = ''
    return
  }
  const next = [...props.tags]
  for (const tag of additions) {
    if (next.length >= MAX_TAGS) break
    if (!next.some(item => item.toLocaleLowerCase() === tag.toLocaleLowerCase())) {
      next.push(tag)
    }
  }
  tagInput.value = ''
  emit('update:tags', next)
}

function removeTag(index: number) {
  emit('update:tags', props.tags.filter((_, idx) => idx !== index))
}

function focusNote() {
  revisionNote.value?.focusNote()
}

defineExpose({ focusNote })
</script>

<!-- Material Web components use native named slots. -->
<template>
  <aside data-testid="review-editor-aside" :aria-label="t(`${EDITOR}.inspector.submitHeading`)">
    <input ref="fileInput" class="sr-only" type="file" :accept="acceptAttribute" @change="onFileSelected">

    <!-- 1. 置顶：修订说明、实时改动摘要与提交台 -->
    <section class="inspector-card">
      <header class="inspector-card__head">
        <div class="flex min-w-0 items-center gap-2">
          <span class="inspector-card__icon"><UIcon name="i-lucide-clipboard-check" class="size-4" /></span>
          <h3 class="inspector-card__title">
            {{ t(`${EDITOR}.inspector.submitHeading`) }}
          </h3>
        </div>
        <span v-if="editingPendingRevision" class="pending-merge-pill">
          {{ t(`${EDITOR}.inspector.pendingRevisionBadge`) }}
        </span>
      </header>

      <div class="context-strip">
        <div class="context-cell">
          <span>{{ t('admin.content.review.inspector.basics.type') }}</span>
          <strong>{{ t(`creator.types.${articleType}.label`) }}</strong>
        </div>
        <div class="context-cell">
          <span>{{ t('admin.content.review.inspector.author.eyebrow') }}</span>
          <strong class="truncate" :title="authorName">{{ authorName }}</strong>
        </div>
      </div>

      <ModeratorRevisionNote
        ref="revisionNote"
        test-prefix="review"
        :note="note"
        :changes="changeLabels"
        :hint="t(`${EDITOR}.noteHint`)"
        :max-length="1000"
        :save-block-reason="saveBlockReason"
        :busy="busy"
        @update:note="emit('update:note', $event)"
      />

      <div class="submit-actions">
        <md-outlined-button :disabled="busy || undefined" @click="emit('cancel')">
          {{ t(`${EDITOR}.cancel`) }}
        </md-outlined-button>
        <md-filled-button data-testid="review-editor-save" :disabled="!canSave || undefined" @click="emit('save')">
          <UIcon slot="icon" name="i-lucide-save" class="size-4" />
          {{ t(`${EDITOR}.save`) }}
        </md-filled-button>
      </div>
    </section>

    <!-- 2. 作品封面（16:9 舞台 + 媒体库选图 / 本地上传 / 移除） -->
    <section class="inspector-card">
      <ModeratorCoverField
        test-prefix="review"
        :heading="t(`${EDITOR}.cover.heading`)"
        :has-cover="Boolean(coverAssetId)"
        :preview-url="coverPreviewUrl"
        :filename="coverFilename"
        :library="Boolean(mediaPicker)"
        :disabled="busy || uploading"
        @pick="pickCoverFromLibrary"
        @upload="uploadNewCover"
        @clear="emit('update:coverAssetId', null)"
      />
      <p v-if="uploadMessage" class="upload-status" aria-live="polite">
        {{ uploadMessage }}
      </p>
    </section>

    <!-- 3. 公开范围、内容分级与展示版式 -->
    <section class="inspector-card">
      <header class="inspector-card__head">
        <div class="flex min-w-0 items-center gap-2">
          <span class="inspector-card__icon"><UIcon name="i-lucide-sliders-horizontal" class="size-4" /></span>
          <div class="min-w-0">
            <h3 class="inspector-card__title">
              {{ t(`${EDITOR}.inspector.publishingHeading`) }}
            </h3>
          </div>
        </div>
      </header>

      <div class="publishing-fields">
        <md-outlined-select
          class="material-field"
          data-testid="review-editor-visibility"
          menu-positioning="fixed"
          :label="t(`${EDITOR}.info.visibility`)"
          :value="visibility"
          :disabled="busy || undefined"
          @change="emit('update:visibility', textOf($event) as ContentArticleDetail['visibility'])"
        >
          <md-select-option
            v-for="option in visibilityOptions"
            :key="option.value"
            :value="option.value"
            :display-text="option.label"
          >
            <div slot="headline">
              {{ option.label }}
            </div>
          </md-select-option>
        </md-outlined-select>

        <md-outlined-select
          class="material-field"
          data-testid="review-editor-rating"
          menu-positioning="fixed"
          :label="t(`${EDITOR}.info.rating`)"
          :value="rating"
          :disabled="busy || undefined"
          @change="emit('update:rating', textOf($event) as ContentArticleDetail['rating'])"
        >
          <md-select-option
            v-for="option in ratingOptions"
            :key="option.value"
            :value="option.value"
            :display-text="option.label"
          >
            <div slot="headline">
              {{ option.label }}
            </div>
          </md-select-option>
        </md-outlined-select>

        <div v-if="articleType === 'GALLERY'" data-testid="review-editor-gallery-metadata">
          <md-outlined-select
            class="material-field"
            data-testid="review-editor-gallery-layout"
            menu-positioning="fixed"
            :label="t(`${EDITOR}.gallery.layoutStyle`)"
            :value="galleryLayout"
            :disabled="busy || undefined"
            @change="emit('update:galleryLayout', textOf($event) as GalleryLayoutStyle)"
          >
            <md-select-option
              v-for="option in galleryLayoutOptions"
              :key="option.value"
              :value="option.value"
              :display-text="option.label"
            >
              <div slot="headline">
                {{ option.label }}
              </div>
            </md-select-option>
          </md-outlined-select>
        </div>
      </div>
    </section>

    <!-- 4. 作品分类（层级分组）与作品标签（显式添加按钮 + 计数） -->
    <section class="inspector-card">
      <header class="inspector-card__head">
        <div class="flex min-w-0 items-center gap-2">
          <span class="inspector-card__icon"><UIcon name="i-lucide-tags" class="size-4" /></span>
          <h3 class="inspector-card__title">
            {{ t(`${EDITOR}.inspector.classificationHeading`) }}
          </h3>
        </div>
        <span v-if="selectedTermIds.length" class="count-pill">
          {{ t(`${EDITOR}.inspector.selectedTerms`, { count: selectedTermIds.length }) }}
        </span>
      </header>

      <div v-if="taxonomySections.length" class="taxonomy-sections" data-testid="review-editor-taxonomy">
        <div v-for="section in taxonomySections" :key="section.key" class="taxonomy-group">
          <div v-if="section.heading" class="taxonomy-group__header">
            <span class="taxonomy-group__title">{{ section.heading }}</span>
          </div>
          <md-chip-set class="taxonomy-chip-set">
            <md-filter-chip
              v-if="section.rootTerm"
              :key="section.rootTerm.id"
              :data-testid="`review-editor-term-${section.rootTerm.id}`"
              :label="termLabel(section.rootTerm)"
              :selected="selectedTermIds.includes(section.rootTerm.id) || undefined"
              :disabled="busy || undefined"
              @click.prevent="emit('toggle-term', section.rootTerm.id)"
            />
            <md-filter-chip
              v-for="term in section.terms"
              :key="term.id"
              :data-testid="`review-editor-term-${term.id}`"
              :label="termLabel(term)"
              :selected="selectedTermIds.includes(term.id) || undefined"
              :disabled="busy || undefined"
              @click.prevent="emit('toggle-term', term.id)"
            />
          </md-chip-set>
        </div>
      </div>

      <div class="tags-block">
        <div class="tags-block__header">
          <span class="tags-block__label">{{ t(`${EDITOR}.info.tags`) }}</span>
          <span class="tags-block__counter">{{ t(`${EDITOR}.inspector.tagCount`, { count: tags.length, max: MAX_TAGS }) }}</span>
        </div>

        <div class="tags-input-row">
          <md-outlined-text-field
            class="material-field"
            data-testid="review-editor-tag-input"
            :label="t(`${EDITOR}.info.tags`)"
            :placeholder="t(`${EDITOR}.info.tagsPlaceholder`)"
            :value="tagInput"
            :maxlength="60"
            :disabled="busy || tags.length >= MAX_TAGS || undefined"
            @input="tagInput = textOf($event)"
            @keydown.enter.prevent="addTags"
            @blur="addTags"
          />
          <md-icon-button
            type="button"
            class="tag-add-btn"
            data-testid="review-editor-tag-add"
            :disabled="busy || !tagInput.trim() || tags.length >= MAX_TAGS || undefined"
            :title="t(`${EDITOR}.inspector.addTagAction`)"
            :aria-label="t(`${EDITOR}.inspector.addTagAction`)"
            @click="addTags"
          >
            <UIcon name="i-lucide-plus" class="size-4" />
          </md-icon-button>
        </div>

        <md-chip-set v-if="tags.length" class="tag-pill-list" :aria-label="t(`${EDITOR}.info.tagsLabel`)">
          <md-input-chip
            v-for="(tag, index) in tags"
            :key="`${tag}-${index}`"
            :label="`#${tag}`"
            remove-only
            @remove="removeTag(index)"
          />
        </md-chip-set>
      </div>
    </section>
  </aside>
</template>

<style scoped>
.inspector-card {
  display: grid;
  min-width: 0;
  gap: 14px;
  padding: 18px 20px;
  border-radius: var(--md-sys-shape-extra-large, 24px);
  background: var(--md-sys-color-surface-container-low);
}

.inspector-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.inspector-card__icon {
  display: inline-flex;
  width: 30px;
  height: 30px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.inspector-card__title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 700;
}

.pending-merge-pill,
.count-pill {
  flex-shrink: 0;
  border-radius: 9999px;
  padding: 2px 9px;
  font-size: 11px;
  font-weight: 700;
  color: var(--md-sys-color-on-tertiary-container);
  background: var(--md-sys-color-tertiary-container);
}

.count-pill {
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.context-strip {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.context-cell {
  display: grid;
  min-width: 0;
  gap: 2px;
  padding: 8px 11px;
  border-radius: 12px;
  background: var(--md-sys-color-surface-container);
}

.context-cell span {
  font-size: 11px;
  color: var(--md-sys-color-on-surface-variant);
}

.context-cell strong {
  font-size: 12.5px;
  font-weight: 700;
}

.submit-actions {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 8px;
}

.publishing-fields {
  display: grid;
  gap: 12px;
}

.taxonomy-sections {
  display: grid;
  gap: 10px;
  padding: 11px 12px;
  border-radius: 14px;
  background: var(--md-sys-color-surface-container);
}

.taxonomy-group {
  display: grid;
  gap: 6px;
}

.taxonomy-group + .taxonomy-group {
  padding-top: 8px;
  border-top: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 45%, transparent);
}

.taxonomy-group__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.taxonomy-group__title {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--md-sys-color-on-surface-variant);
}

.taxonomy-chip-set {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  --md-filter-chip-container-height: 29px;
  --md-filter-chip-container-shape: 9999px;
  --md-filter-chip-label-text-size: 12px;
}

.tags-block {
  display: grid;
  gap: 8px;
}

.tags-block__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.tags-block__label {
  font-size: 12.5px;
  font-weight: 700;
}

.tags-block__counter {
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  color: var(--md-sys-color-on-surface-variant);
}

.tags-input-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  gap: 6px;
}

.tag-add-btn {
  margin-top: 6px;
  border-radius: 9999px;
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}

.tag-pill-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  --md-input-chip-container-height: 29px;
  --md-input-chip-container-shape: 9999px;
  --md-input-chip-label-text-size: 12px;
}

.material-field {
  width: 100%;
  min-width: 0;
}

.upload-status {
  margin: 0;
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-size: 12px;
}
</style>
