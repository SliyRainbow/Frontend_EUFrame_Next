<script setup lang="ts">
/**
 * 商品规格专属图片选择弹窗。
 *
 * 仅在用户点开某条 SKU 的配图按钮时按需挂载，避免 50 行规格表格在关闭状态下
 * 重复挂载 ModalDialog、useFileUpload 与主图地址过滤逻辑。
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import { useFileUpload } from '../../composables/ui/useFileUpload'
import { resolveErrorMessage } from '../../utils/errorMessage'
import { safeImageUrl } from '../../utils/safeUrl'

const props = defineProps<{
  modelValue: string
  galleryUrls: readonly string[]
  testId: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'uploading-change': [uploading: boolean]
  'open-library': []
  'close': []
}>()

const { t } = useI18n()
const { upload, uploading, accept } = useFileUpload()

const fileInput = ref<HTMLInputElement | null>(null)
const error = ref<string | null>(null)
let lastReportedUploading = false

watch(uploading, (val) => {
  lastReportedUploading = val
  emit('uploading-change', val)
})

onBeforeUnmount(() => {
  if (lastReportedUploading) {
    lastReportedUploading = false
    emit('uploading-change', false)
  }
})

const validGalleryUrls = computed(() =>
  [...new Set(props.galleryUrls.map(url => safeImageUrl(url)).filter(Boolean))]
)

function triggerUpload() {
  error.value = null
  fileInput.value?.click()
}

async function onFilePicked(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  error.value = null
  try {
    const url = await upload(file, { visibility: 'public' })
    emit('update:modelValue', url)
    emit('close')
  } catch (err) {
    error.value = resolveErrorMessage(err, t, 'merchant.products.editor.gallery.uploadFailed')
  }
}

function openMediaLibrary() {
  emit('open-library')
}

function pickGalleryUrl(url: string) {
  emit('update:modelValue', url)
  emit('close')
}

function clearImage() {
  emit('update:modelValue', '')
  emit('close')
}
</script>

<template>
  <ModalDialog
    :open="true"
    icon="i-lucide-image-plus"
    max-width="28rem"
    :title="t('merchant.products.editor.skuImage.dialogTitle')"
    :data-testid="`${testId}-dialog`"
    @close="emit('close')"
  >
    <div class="ui-dialog-form">
      <p class="ui-dialog-lead">
        {{ t('merchant.products.editor.skuImage.dialogHint') }}
      </p>

      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          :data-testid="`${testId}-upload`"
          :disabled="uploading"
          class="ui-dialog-btn ui-dialog-btn--tonal"
          @click="triggerUpload"
        >
          {{ uploading ? t('common.loading') : t('merchant.products.editor.skuImage.uploadLocal') }}
        </button>
        <button
          type="button"
          :data-testid="`${testId}-library`"
          :disabled="uploading"
          class="ui-dialog-btn ui-dialog-btn--text"
          @click="openMediaLibrary"
        >
          {{ t('merchant.products.editor.skuImage.pickFromLibrary') }}
        </button>
        <button
          v-if="modelValue"
          type="button"
          :data-testid="`${testId}-clear`"
          :disabled="uploading"
          class="ui-dialog-btn ui-dialog-btn--text !text-[var(--md-sys-color-error)]"
          @click="clearImage"
        >
          {{ t('merchant.products.editor.skuImage.clear') }}
        </button>
      </div>

      <div v-if="validGalleryUrls.length" class="space-y-2 border-t border-[var(--md-sys-color-outline-variant)]/55 pt-3">
        <p class="ui-dialog-field-label m-0">
          {{ t('merchant.products.editor.skuImage.pickFromGallery') }}
        </p>
        <div class="grid grid-cols-5 gap-2">
          <button
            v-for="(url, index) in validGalleryUrls"
            :key="url"
            type="button"
            :data-testid="`${testId}-gallery-${index}`"
            :aria-label="t('merchant.products.editor.skuImage.selectGalleryImage', { index: index + 1 })"
            :aria-pressed="modelValue === url"
            class="aspect-square cursor-pointer overflow-hidden rounded-[var(--md-sys-shape-small)] border transition-colors"
            :class="modelValue === url
              ? 'border-[var(--md-sys-color-primary)] ring-2 ring-[var(--md-sys-color-primary)]/40'
              : 'border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-primary)]'"
            @click="pickGalleryUrl(url)"
          >
            <img :src="url" alt="" class="size-full object-cover" loading="lazy">
          </button>
        </div>
      </div>

      <p v-if="error" role="alert" class="ui-dialog-error">
        {{ error }}
      </p>
    </div>

    <template #actions>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
        {{ t('common.cancel') }}
      </button>
    </template>
  </ModalDialog>

  <input
    ref="fileInput"
    type="file"
    :accept="accept"
    class="hidden"
    :data-testid="`${testId}-file`"
    @change="onFilePicked"
  >
</template>
