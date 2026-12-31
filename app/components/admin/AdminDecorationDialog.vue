<script setup lang="ts">
/**
 * 新建或编辑一件装扮：种类（只在新建时选）、外观、标价、时长、上下架与排序，右边实时预览。
 *
 * - 头像框传一张正方形透明图（PNG / WebP），头像占中间约 74%——不裁切，透明边要保留；
 * - 头衔填文字与颜色，徽章的前景与底色由颜色推出，深浅两种模式都看得清；
 * - 名称、标价、时长、上下架与排序是系统商城共用的字段（ListingFields）；
 * - 改价、改时长不影响已经卖出的：买家的到期时间在购买时就算定了。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import FormField from '../ui/FormField.vue'
import ModalDialog from '../ui/ModalDialog.vue'
import ListingFields from './wallet-pay/ListingFields.vue'
import DecorationPreview from '../decoration/DecorationPreview.vue'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useFileUpload } from '../../composables/ui/useFileUpload'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { createCatalogItem, updateCatalogItem, type CatalogItem } from '../../features/decoration/api/admin'
import {
  TITLE_MAX_LENGTH,
  catalogDraftOf,
  catalogFormOf,
  catalogFormProblem,
  emptyCatalogForm,
  type CatalogForm
} from '../../features/decoration/model/catalogForm'
import { DECORATION_KINDS, type DecorationKind } from '../../features/decoration/model/decoration'
import { kindLabel } from '../../features/decoration/presentation/decoration'
import { resolveErrorMessage } from '../../utils/errorMessage'
import { textOf } from '../../utils/controlValue'

const props = defineProps<{
  open: boolean
  /** 要改的那件；null 是新建。 */
  editing: CatalogItem | null
}>()

const emit = defineEmits<{ close: [], saved: [item: CatalogItem] }>()

const { t } = useI18n()
const feedback = useFeedback()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const uploader = useFileUpload()

const kind = ref<DecorationKind>('AVATAR_FRAME')
const form = ref<CatalogForm>(emptyCatalogForm())
const saving = ref(false)
/** 点过一次保存才亮出错误：刚打开的空表单不该一片红。 */
const attempted = ref(false)
const uploadError = ref<string | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const { sessionKey } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, props.open, props.editing?.id]))
const writes = useRequestScope(identity)
const uploads = useRequestScope(() => JSON.stringify([identity.value, kind.value]))
watch(identity, () => { saving.value = false; attempted.value = false; uploadError.value = null }, { flush: 'sync' })
watch(sessionKey, () => { form.value = emptyCatalogForm(); kind.value = 'AVATAR_FRAME' }, { flush: 'sync' })

watch(() => [props.open, props.editing] as const, ([open, editing]) => {
  if (!open) { form.value = emptyCatalogForm(); return }
  kind.value = editing?.kind ?? 'AVATAR_FRAME'
  form.value = editing ? catalogFormOf(editing) : emptyCatalogForm()
  attempted.value = false
  uploadError.value = null
}, { immediate: true })

const problem = computed(() => catalogFormProblem(kind.value, form.value))
const shownProblem = computed(() => (attempted.value ? problem.value : null))
const preview = computed(() => ({
  kind: kind.value,
  imageUrl: form.value.imageUrl.trim() || null,
  titleText: form.value.titleText.trim() || null,
  color: /^#[0-9a-fA-F]{6}$/.test(form.value.color.trim()) ? form.value.color.trim().toLowerCase() : null
}))

function look(key: 'imageUrl' | 'titleText' | 'color', value: string) {
  form.value = { ...form.value, [key]: value }
}

function pickImage() {
  if (uploader.uploading.value) return
  uploadError.value = null
  fileInput.value?.click()
}

async function onImagePicked(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file) return
  const request = uploads.begin(true)
  try {
    const url = await uploader.upload(file)
    if (request.current()) look('imageUrl', url)
  } catch (reason) {
    if (!request.current()) return
    if (reason instanceof DOMException && reason.name === 'AbortError') return
    // 就地显示在图片旁边；标 silent 让全局钩子别再弹一次
    if (reason && typeof reason === 'object' && 'silent' in reason) (reason as { silent: boolean }).silent = true
    uploadError.value = resolveErrorMessage(reason, t, 'admin.decorations.form.uploadFailed')
  } finally { request.finish() }
}

async function save() {
  attempted.value = true
  if (!props.open || problem.value || saving.value || uploader.uploading.value) return
  const request = writes.begin()
  const editing = props.editing
  saving.value = true
  try {
    const draft = catalogDraftOf(kind.value, form.value)
    const saved = editing
      ? await updateCatalogItem(editing.id, draft, { apiBase, signal: request.signal })
      : await createCatalogItem(kind.value, draft, { apiBase, signal: request.signal })
    if (!request.current()) return
    feedback.success(t(editing ? 'admin.decorations.updated' : 'admin.decorations.created'))
    emit('saved', saved)
  } catch {
    // 后端的说法由全局错误钩子提示；对话框留着好改
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}
</script>

<template>
  <ModalDialog
    :open="open"
    :title="editing ? t('admin.decorations.editTitle') : t('admin.decorations.createTitle')"
    icon="i-lucide-sparkles"
    max-width="46rem"
    data-testid="admin-decoration-dialog"
    @close="emit('close')"
  >
    <div class="grid gap-5 md:grid-cols-[1fr_12rem]">
      <div class="space-y-4">
        <div v-if="!editing" class="space-y-2">
          <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
            {{ t('admin.decorations.form.kind') }}
          </p>
          <div class="flex flex-wrap gap-2">
            <md-filter-chip
              v-for="value in DECORATION_KINDS"
              :key="value"
              :data-testid="`admin-decoration-kind-${value.toLowerCase()}`"
              :label="kindLabel(value, t)"
              :selected="kind === value || undefined"
              @click="kind = value"
            />
          </div>
        </div>
        <p v-else class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('admin.decorations.form.kindFixed', { kind: kindLabel(kind, t) }) }}
        </p>

        <ListingFields v-model:form="form" :problem="shownProblem" test-id-prefix="admin-decoration" points-only>
          <div v-if="kind === 'AVATAR_FRAME'" class="flex flex-col gap-2">
            <span class="ui-dialog-field-label">{{ t('admin.decorations.form.image') }}</span>
            <p class="ui-dialog-field__hint m-0 leading-relaxed">
              {{ t('admin.decorations.form.imageHint') }}
            </p>
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" data-testid="admin-decoration-upload" :disabled="uploader.uploading.value" class="ui-dialog-btn ui-dialog-btn--tonal" @click="pickImage">
                {{ uploader.uploading.value ? t('admin.decorations.form.uploading') : t(form.imageUrl ? 'admin.decorations.form.changeImage' : 'admin.decorations.form.uploadImage') }}
              </button>
              <input ref="fileInput" type="file" class="hidden" :accept="uploader.accept.value" @change="onImagePicked">
            </div>
            <p v-if="uploadError" role="alert" class="ui-dialog-error">
              {{ uploadError }}
            </p>
            <p v-else-if="shownProblem === 'image'" class="ui-dialog-error">
              {{ t('admin.decorations.errors.image') }}
            </p>
          </div>

          <FormField
            v-if="kind === 'USER_TITLE'"
            v-slot="{ id, describedBy, invalid }"
            :label="t('admin.decorations.form.titleText')"
            :error="shownProblem === 'title' ? t('admin.decorations.errors.title', { max: TITLE_MAX_LENGTH }) : ''"
          >
            <div class="ui-dialog-field">
              <input
                :id="id"
                type="text"
                data-testid="admin-decoration-title-text"
                :value="form.titleText"
                :maxlength="TITLE_MAX_LENGTH"
                :placeholder="t('admin.decorations.form.titleText')"
                :aria-invalid="invalid ? 'true' : undefined"
                :aria-describedby="describedBy"
                class="ui-dialog-field__input"
                @input="look('titleText', textOf($event))"
              >
            </div>
          </FormField>

          <FormField
            v-if="kind === 'USER_TITLE'"
            v-slot="{ id, describedBy, invalid }"
            :label="t('admin.decorations.form.titleColor')"
            :error="shownProblem === 'color' ? t('admin.decorations.errors.color') : ''"
          >
            <div class="flex items-center gap-3">
              <span
                data-testid="admin-decoration-color-swatch"
                aria-hidden="true"
                class="size-12 shrink-0 rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)]"
                :style="{ backgroundColor: preview.color ?? 'transparent' }"
              />
              <div class="ui-dialog-field min-w-0 flex-1">
                <input
                  :id="id"
                  type="text"
                  data-testid="admin-decoration-color"
                  :value="form.color"
                  :placeholder="t('admin.decorations.form.titleColor')"
                  :aria-invalid="invalid ? 'true' : undefined"
                  :aria-describedby="describedBy"
                  class="ui-dialog-field__input"
                  @input="look('color', textOf($event))"
                >
              </div>
            </div>
          </FormField>
        </ListingFields>
      </div>

      <aside :aria-label="t('admin.decorations.form.preview')" class="space-y-2 self-start">
        <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
          {{ t('admin.decorations.form.preview') }}
        </p>
        <div class="grid h-40 place-items-center rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container)]">
          <DecorationPreview :item="preview" />
        </div>
      </aside>
    </div>

    <template #actions>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
        {{ t('common.cancel') }}
      </button>
      <button type="button" data-testid="admin-decoration-save" :disabled="saving || uploader.uploading.value" class="ui-dialog-btn ui-dialog-btn--primary" @click="save">
        {{ t('common.save') }}
      </button>
    </template>
  </ModalDialog>
</template>
