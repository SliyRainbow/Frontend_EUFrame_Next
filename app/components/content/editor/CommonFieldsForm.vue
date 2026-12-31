<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import ContentRichTextEditor from './ContentRichTextEditor.vue'
import IconButton from '../../ui/IconButton.vue'
import MediaAssetField from './MediaAssetField.vue'
import TaxonomyPicker from './TaxonomyPicker.vue'
import type { ContentDraftType, ContentDraftValidationIssue, ContentRating, ContentVisibility } from '../../../features/content/model/draft'

const props = defineProps<{
  type: ContentDraftType
  title: string
  summary: string
  bodyHtml: string
  coverAssetId: string
  tags: string[]
  taxonomyTermIds: string[]
  rating: ContentRating
  visibility: ContentVisibility
  issues: ContentDraftValidationIssue[]
}>()

const emit = defineEmits<{
  'update:title': [value: string]
  'update:summary': [value: string]
  'update:bodyHtml': [value: string]
  'update:coverAssetId': [value: string]
  'update:tags': [value: string[]]
  'update:taxonomyTermIds': [value: string[]]
  'update:rating': [value: ContentRating]
  'update:visibility': [value: ContentVisibility]
  /** 图集说明里拖入/粘贴的图片文件：图集的图片只放图集区，由编辑器外壳转交 */
  'body-image-files': [files: File[]]
  'images-pending': [pending: boolean]
}>()

const { t } = useI18n()
const tagInput = ref('')
const ratingOptions = computed(() => (['GENERAL', 'TEEN', 'ADULT'] satisfies ContentRating[]).map(option => ({ value: option, label: t(`creator.rating.${option}`) })))
const visibilityOptions = computed(() => (['PUBLIC', 'MEMBERS_ONLY', 'PRIVATE', 'UNLISTED'] satisfies ContentVisibility[]).map(option => ({ value: option, label: t(`creator.visibility.${option}`) })))
const commonIssue = computed(() => props.issues.find(issue => !issue.path.includes('.') || issue.path.startsWith('tags.')))
const bodyIssue = computed(() => props.issues.find(issue => issue.path === 'bodyHtml'))
const bodyError = computed(() => bodyIssue.value ? t(`creator.validation.${bodyIssue.value.code}`) : false)
/** 小说的作品正文是作品介绍：正文写在章节里 */
const bodyLabel = computed(() => props.type === 'LITERATURE' ? t('creator.literature.intro') : t('creator.editor.body'))
const bodyPlaceholder = computed(() => props.type === 'LITERATURE' ? t('creator.literature.introPlaceholder') : undefined)

function value(event: Event): string {
  return (event.target as HTMLInputElement | HTMLTextAreaElement).value
}

function addTags() {
  const additions = tagInput.value.split(/[,，\n]/).map(tag => tag.trim()).filter(Boolean)
  if (!additions.length) return
  const next = [...props.tags]
  additions.forEach((tag) => {
    if (!next.some(existing => existing.toLocaleLowerCase() === tag.toLocaleLowerCase())) next.push(tag)
  })
  emit('update:tags', next)
  tagInput.value = ''
}

function removeTag(index: number) {
  emit('update:tags', props.tags.filter((_, tagIndex) => tagIndex !== index))
}
</script>

<template>
  <section data-testid="common-fields-form" class="space-y-5">
    <header>
      <h2 class="text-base font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ t('creator.editor.commonSection') }}
      </h2>
      <p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('creator.editor.requiredHint') }}
      </p>
    </header>

    <div class="editor-fields-layout">
      <div class="editor-fields-primary">
        <label class="editor-field-title block space-y-1.5">
          <span class="block text-sm font-medium leading-5">{{ t('creator.editor.title') }} <span class="text-[var(--md-sys-color-error)]">*</span></span>
          <input data-testid="content-title-input" :value="title" maxlength="200" class="h-12 w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-4 text-base font-medium outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" :placeholder="t('creator.editor.titlePlaceholder')" @input="emit('update:title', value($event))">
        </label>

        <label class="editor-field-summary block space-y-1.5">
          <span class="flex items-center justify-between gap-3 text-sm font-medium leading-5"><span>{{ t('creator.editor.summary') }}</span><span class="font-normal text-[var(--md-sys-color-on-surface-variant)]">{{ summary.length }}/500</span></span>
          <textarea data-testid="content-summary-input" :value="summary" maxlength="500" rows="3" class="w-full resize-y rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" :placeholder="t('creator.editor.summaryPlaceholder')" @input="emit('update:summary', value($event))" />
        </label>

        <div class="editor-field-body space-y-1.5">
          <span class="block text-sm font-medium leading-5">{{ bodyLabel }}</span>
          <ClientOnly>
            <ContentRichTextEditor hidden-content :model-value="bodyHtml" :error="bodyError" :max-length="500000" :images="type === 'GALLERY' ? 'forbid' : 'upload'" :placeholder="bodyPlaceholder" test-id="content-body-input" @update:model-value="emit('update:bodyHtml', $event)" @image-files="emit('body-image-files', $event)" @images-pending="emit('images-pending', $event)" />
            <template #fallback>
              <div data-testid="content-body-input-loading" class="min-h-[16rem] rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)]" aria-busy="true">
                <span class="sr-only">{{ t('creator.editor.richText.loading') }}</span>
              </div>
            </template>
          </ClientOnly>
        </div>
      </div>

      <aside :aria-label="t('creator.editor.secondaryFieldsLabel')" class="editor-fields-secondary">
        <div class="editor-field-media">
          <MediaAssetField :model-value="coverAssetId" :label="t('creator.editor.coverAsset')" kind="image" test-id="content-cover-asset" @update:model-value="emit('update:coverAssetId', $event)" />
        </div>

        <div class="editor-field-settings grid gap-4 min-[480px]:grid-cols-2 lg:grid-cols-1">
          <UMdSelect size="md" :model-value="visibility" :options="visibilityOptions" :label="t('creator.editor.visibility')" test-id="content-visibility-select" @update:model-value="emit('update:visibility', $event as ContentVisibility)" />
          <UMdSelect size="md" :model-value="rating" :options="ratingOptions" :label="t('creator.editor.rating')" test-id="content-rating-select" @update:model-value="emit('update:rating', $event as ContentRating)" />
        </div>

        <div class="editor-field-taxonomy space-y-1.5">
          <span class="block text-sm font-medium leading-5">{{ t('creator.editor.category') }}</span>
          <TaxonomyPicker :type="type" :model-value="taxonomyTermIds" @update:model-value="emit('update:taxonomyTermIds', $event)" />
        </div>

        <div class="editor-field-tags space-y-1.5">
          <label for="content-tags-input" class="block text-sm font-medium leading-5">{{ t('creator.editor.tags') }}</label>
          <div class="flex gap-2">
            <input id="content-tags-input" v-model="tagInput" data-testid="content-tags-input" class="h-11 min-w-0 flex-1 rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" :placeholder="t('creator.editor.tagsPlaceholder')" @keydown.enter.prevent="addTags" @blur="addTags">
            <button type="button" class="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]" :title="t('creator.editor.addTag')" :aria-label="t('creator.editor.addTag')" @click="addTags">
              <UIcon name="i-lucide-plus" class="size-4" />
            </button>
          </div>
          <div v-if="tags.length" data-testid="content-tags" class="flex flex-wrap gap-2">
            <span v-for="(tag, index) in tags" :key="`${tag}-${index}`" class="inline-flex min-h-8 max-w-full items-center gap-1 rounded-full bg-[var(--md-sys-color-tertiary-container)] pl-3 pr-1 text-xs font-medium text-[var(--md-sys-color-on-tertiary-container)]">
              <span class="min-w-0 break-all">{{ tag }}</span>
              <IconButton size="compact" variant="standard" :label="t('creator.editor.removeTag', { tag })" class="text-current" @click="removeTag(index)">
                <UIcon name="i-lucide-x" class="size-3" aria-hidden="true" />
              </IconButton>
            </span>
          </div>
        </div>
      </aside>
    </div>

    <p v-if="commonIssue" class="text-sm text-[var(--md-sys-color-error)]" role="alert">
      {{ t(`creator.validation.${commonIssue.code}`) }}
    </p>
  </section>
</template>

<style scoped>
.editor-fields-layout {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.editor-fields-primary,
.editor-fields-secondary {
  display: contents;
}

.editor-field-title { order: 1; }
.editor-field-summary { order: 2; }
.editor-field-media { order: 3; }
.editor-field-settings { order: 4; }
.editor-field-taxonomy { order: 5; }
.editor-field-tags { order: 6; }
.editor-field-body { order: 7; }

@media (min-width: 1024px) {
  .editor-fields-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 20rem;
    align-items: start;
    gap: 1.25rem;
  }

  /* 列内的单列轨道必须能收窄：隐式 auto 轨道按内容最小宽度撑开，正文编辑器那排固定宽度的工具按钮
     会把主列撑出去压到副列上（1280 宽时压住 @ 等按钮），工具栏也就不会按设计横向滚动 */
  .editor-fields-primary,
  .editor-fields-secondary {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    gap: 1.25rem;
  }
}
</style>
