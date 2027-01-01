<script setup lang="ts">
/**
 * 店铺设置里的头像一栏：上传（先裁成正方形）、换一张、恢复默认。
 *
 * <p>只改表单里的值，跟店名、简介一起点「保存」才生效——上传即保存的话，
 * 表单里还没保存的店名改动要么被一起提交、要么被刷新掉，两样都不对。</p>
 *
 * <p>没设头像时，买家看到的是店主的个人头像（后端 MerchantDirectory 的规则）；
 * 这里的预览照同一规则画，所以 {@code fallbackUrl} 由页面传入店主本人的头像。</p>
 */
import { computed, defineAsyncComponent, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '#imports'
import MerchantAvatar from './MerchantAvatar.vue'
import { useFileUpload } from '../../composables/ui/useFileUpload'
import { isAbortError } from '../../utils/abortError'
import { resolveErrorMessage } from '../../utils/errorMessage'
import { UI_TRANSITION_MS } from '../../utils/uiMotion'

const ImageCropperDialog = defineAsyncComponent(() => import('../shared/ImageCropperDialog.vue'))

const props = defineProps<{
  /** 店铺自己设的头像地址；空串表示没设。 */
  modelValue: string
  /** 没设时显示的头像（店主的个人头像）。 */
  fallbackUrl: string | null
  shopName: string
  /** 表单里的头像与已保存的不同：提示「保存后生效」。 */
  unsaved: boolean
}>()

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const { t } = useI18n()
const { upload, uploading } = useFileUpload()

const input = ref<HTMLInputElement | null>(null)
const pickedFile = ref<File | null>(null)
const cropOpen = ref(false)
const error = ref<string | null>(null)

const previewUrl = computed(() => props.modelValue || props.fallbackUrl)

let clearPickedFileTimer: ReturnType<typeof setTimeout> | null = null

function clearPickedFileTimerIfPending() {
  if (clearPickedFileTimer !== null) {
    clearTimeout(clearPickedFileTimer)
    clearPickedFileTimer = null
  }
}

watch(cropOpen, (isOpen) => {
  clearPickedFileTimerIfPending()
  if (isOpen) return
  clearPickedFileTimer = setTimeout(() => {
    clearPickedFileTimer = null
    if (!cropOpen.value) pickedFile.value = null
  }, UI_TRANSITION_MS.dialog.leave)
})

onBeforeUnmount(() => {
  clearPickedFileTimerIfPending()
})

function pick() {
  if (uploading.value) return
  error.value = null
  input.value?.click()
}

function onFilePicked(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  // 清空以便再次选同一个文件也能触发 change
  target.value = ''
  if (!file) return
  clearPickedFileTimerIfPending()
  pickedFile.value = file
  cropOpen.value = true
}

async function onCropped(blob: Blob) {
  try {
    emit('update:modelValue', await upload(new File([blob], 'shop-avatar.jpg', { type: blob.type })))
  } catch (reason) {
    if (isAbortError(reason)) return
    // 错误就地显示在头像旁边；标 silent 让全局钩子别再弹一次同样的 toast
    if (reason && typeof reason === 'object' && 'silent' in reason) (reason as { silent: boolean }).silent = true
    error.value = resolveErrorMessage(reason, t, 'merchant.settings.avatar.uploadFailed')
  } finally {
    clearPickedFileTimerIfPending()
    pickedFile.value = null
  }
}
</script>

<template>
  <div data-testid="shop-avatar-field" class="flex items-center gap-4">
    <MerchantAvatar :src="previewUrl" :name="shopName" size="lg" />
    <div class="min-w-0 space-y-2">
      <div>
        <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
          {{ t('merchant.settings.avatar.title') }}
        </p>
        <p class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('merchant.settings.avatar.hint') }}
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <md-outlined-button
          type="button"
          data-testid="shop-avatar-upload"
          :disabled="uploading || undefined"
          @click="pick"
        >
          {{ uploading ? t('merchant.settings.avatar.uploading') : t(modelValue ? 'merchant.settings.avatar.change' : 'merchant.settings.avatar.upload') }}
        </md-outlined-button>
        <md-text-button
          v-if="modelValue"
          type="button"
          data-testid="shop-avatar-reset"
          :disabled="uploading || undefined"
          @click="emit('update:modelValue', '')"
        >
          {{ t('merchant.settings.avatar.reset') }}
        </md-text-button>
      </div>
      <p v-if="error" data-testid="shop-avatar-error" role="alert" class="text-xs text-[var(--md-sys-color-error)]">
        {{ error }}
      </p>
      <p v-else-if="unsaved" data-testid="shop-avatar-unsaved" class="text-xs text-[var(--md-sys-color-primary)]">
        {{ t('merchant.settings.avatar.unsaved') }}
      </p>
    </div>
    <input ref="input" type="file" accept="image/*" class="hidden" data-testid="shop-avatar-input" @change="onFilePicked">
    <ImageCropperDialog
      v-if="cropOpen || Boolean(pickedFile)"
      v-model:open="cropOpen"
      :file="pickedFile"
      :aspect-ratio="1"
      :title="t('merchant.settings.avatar.cropTitle')"
      output-mime="image/jpeg"
      :max-output-size="512"
      @cropped="onCropped"
    />
  </div>
</template>
