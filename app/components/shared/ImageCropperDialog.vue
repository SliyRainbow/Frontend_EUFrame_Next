<script setup lang="ts">
/**
 * 图片裁剪弹窗。
 *
 * 设计要点：
 * - 用 vue-advanced-cropper（轻量、纯 Vue 3、TS 完整）
 * - 仅做"读取文件 → 裁剪 → 输出 Blob"三件事；上传由调用方决定
 * - 自动撤销 ObjectURL，避免内存泄漏
 * - 通过 v-model:open 双向控制可见性
 */
import { computed, onScopeDispose, ref, watch } from 'vue'
import { Cropper } from 'vue-advanced-cropper'
import 'vue-advanced-cropper/dist/style.css'
import { useI18n } from '#imports'
import { useFeedback } from '../../composables/ui/useFeedback'
import ModalDialog from '../ui/ModalDialog.vue'
import UIcon from '../ui/UIcon.vue'

const CROP_PAN_STEP = 24
const CROP_ZOOM_IN_FACTOR = 1.2
const CROP_ZOOM_OUT_FACTOR = 0.8

const props = withDefaults(defineProps<{
  open: boolean
  /** 待裁剪文件。父组件用 input 选完文件传入；切到 null 自动关闭 */
  file: File | null
  /** 裁剪框宽高比，例如头像 1，横幅 16/5 */
  aspectRatio: number
  /** 输出图片的最大边长（像素）。默认 1024，避免上传巨图 */
  maxOutputSize?: number
  /** 输出 MIME，默认 image/jpeg；带透明通道用 image/png */
  outputMime?: string
  /** JPEG 质量 0~1，默认 0.92 */
  outputQuality?: number
  title?: string
}>(), {
  maxOutputSize: 1024,
  outputMime: 'image/jpeg',
  outputQuality: 0.92,
  title: ''
})

const emit = defineEmits<{
  'update:open': [value: boolean]
  'cropped': [blob: Blob]
}>()

const { t } = useI18n()
const feedback = useFeedback()

const cropperRef = ref<InstanceType<typeof Cropper> | null>(null)
const objectUrl = ref<string | null>(null)
const submitting = ref(false)
const controlsDisabled = computed(() => !objectUrl.value || submitting.value)

const dialogTitle = computed(() => props.title || t('common.cropper.title'))
onScopeDispose(() => {
  if (objectUrl.value) URL.revokeObjectURL(objectUrl.value)
})

watch(
  () => props.file,
  (file) => {
    if (objectUrl.value) {
      URL.revokeObjectURL(objectUrl.value)
      objectUrl.value = null
    }
    if (file) {
      objectUrl.value = URL.createObjectURL(file)
    }
  },
  { immediate: true }
)

watch(
  () => props.open,
  (open) => {
    if (!open) submitting.value = false
  }
)

function close() {
  emit('update:open', false)
}

function moveCrop(left: number, top: number) {
  if (controlsDisabled.value) return
  cropperRef.value?.move(left, top)
}

function zoomCrop(factor: number) {
  if (controlsDisabled.value) return
  cropperRef.value?.zoom(factor)
}

function resetCrop() {
  if (controlsDisabled.value) return
  cropperRef.value?.reset()
}

function onCropperKeydown(event: KeyboardEvent) {
  if (controlsDisabled.value || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return

  switch (event.key) {
    case 'ArrowUp':
      event.preventDefault()
      moveCrop(0, -CROP_PAN_STEP)
      break
    case 'ArrowDown':
      event.preventDefault()
      moveCrop(0, CROP_PAN_STEP)
      break
    case 'ArrowLeft':
      event.preventDefault()
      moveCrop(-CROP_PAN_STEP, 0)
      break
    case 'ArrowRight':
      event.preventDefault()
      moveCrop(CROP_PAN_STEP, 0)
      break
    case '+':
    case '=':
      event.preventDefault()
      zoomCrop(CROP_ZOOM_IN_FACTOR)
      break
    case '-':
      event.preventDefault()
      zoomCrop(CROP_ZOOM_OUT_FACTOR)
      break
    case '0':
      event.preventDefault()
      resetCrop()
      break
  }
}

async function confirm() {
  const cropper = cropperRef.value
  if (!cropper || submitting.value) return
  submitting.value = true
  try {
    const result = cropper.getResult()
    if (!result.canvas) return
    const canvas = downscale(result.canvas, props.maxOutputSize)
    const blob = await canvasToBlob(canvas, props.outputMime, props.outputQuality)
    emit('cropped', blob)
    close()
  } catch (err) {
    feedback.error(err instanceof Error && err.message.trim() ? err : t('common.cropper.failed'))
  } finally {
    submitting.value = false
  }
}

function downscale(canvas: HTMLCanvasElement, max: number): HTMLCanvasElement {
  const longest = Math.max(canvas.width, canvas.height)
  if (longest <= max) return canvas
  const scale = max / longest
  const out = document.createElement('canvas')
  out.width = Math.round(canvas.width * scale)
  out.height = Math.round(canvas.height * scale)
  const ctx = out.getContext('2d')
  if (!ctx) return canvas
  ctx.drawImage(canvas, 0, 0, out.width, out.height)
  return out
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error(t('common.cropper.failed'))),
      mime,
      quality
    )
  })
}
</script>

<template>
  <ModalDialog
    :open="open"
    data-testid="cropper-dialog"
    icon="i-lucide-crop"
    :title="dialogTitle"
    max-width="48rem"
    closable
    :close-label="t('common.close')"
    @close="close"
  >
    <div class="space-y-3" @keydown="onCropperKeydown">
      <div
        tabindex="0"
        role="region"
        :aria-label="t('common.cropper.stageLabel')"
        data-testid="cropper-stage"
        class="cropper-stage overflow-hidden rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)]"
      >
        <Cropper
          v-if="objectUrl"
          ref="cropperRef"
          :src="objectUrl"
          :stencil-props="{ aspectRatio }"
          class="h-[58vh] max-h-[460px] w-full"
          image-restriction="stencil"
        />
        <div
          v-else
          class="grid h-[58vh] max-h-[460px] place-items-center text-sm text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ t('common.cropper.empty') }}
        </div>
      </div>

      <div
        role="toolbar"
        :aria-label="t('common.cropper.controlsLabel')"
        data-testid="cropper-toolbar"
        class="flex flex-wrap items-center justify-between gap-2"
      >
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="cropper-move-left"
            class="cropper-tool-btn"
            :disabled="controlsDisabled"
            :aria-label="t('common.cropper.moveLeft')"
            :title="t('common.cropper.moveLeft')"
            @click="moveCrop(-CROP_PAN_STEP, 0)"
          >
            <UIcon name="i-lucide-arrow-left" class="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid="cropper-move-up"
            class="cropper-tool-btn"
            :disabled="controlsDisabled"
            :aria-label="t('common.cropper.moveUp')"
            :title="t('common.cropper.moveUp')"
            @click="moveCrop(0, -CROP_PAN_STEP)"
          >
            <UIcon name="i-lucide-arrow-up" class="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid="cropper-move-down"
            class="cropper-tool-btn"
            :disabled="controlsDisabled"
            :aria-label="t('common.cropper.moveDown')"
            :title="t('common.cropper.moveDown')"
            @click="moveCrop(0, CROP_PAN_STEP)"
          >
            <UIcon name="i-lucide-arrow-down" class="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid="cropper-move-right"
            class="cropper-tool-btn"
            :disabled="controlsDisabled"
            :aria-label="t('common.cropper.moveRight')"
            :title="t('common.cropper.moveRight')"
            @click="moveCrop(CROP_PAN_STEP, 0)"
          >
            <UIcon name="i-lucide-arrow-right" class="size-4" aria-hidden="true" />
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="cropper-zoom-out"
            class="cropper-tool-btn"
            :disabled="controlsDisabled"
            :aria-label="t('common.cropper.zoomOut')"
            :title="t('common.cropper.zoomOut')"
            @click="zoomCrop(CROP_ZOOM_OUT_FACTOR)"
          >
            <UIcon name="i-lucide-zoom-out" class="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid="cropper-zoom-in"
            class="cropper-tool-btn"
            :disabled="controlsDisabled"
            :aria-label="t('common.cropper.zoomIn')"
            :title="t('common.cropper.zoomIn')"
            @click="zoomCrop(CROP_ZOOM_IN_FACTOR)"
          >
            <UIcon name="i-lucide-zoom-in" class="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid="cropper-reset"
            class="cropper-tool-btn"
            :disabled="controlsDisabled"
            :aria-label="t('common.cropper.reset')"
            :title="t('common.cropper.reset')"
            @click="resetCrop"
          >
            <UIcon name="i-lucide-rotate-ccw" class="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>

    <template #actions>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="close">
        {{ t('common.cancel') }}
      </button>
      <button
        type="button"
        :disabled="controlsDisabled"
        class="ui-dialog-btn ui-dialog-btn--primary"
        @click="confirm"
      >
        {{ submitting ? t('common.cropper.processing') : t('common.cropper.confirm') }}
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped>
.cropper-stage:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}

.cropper-tool-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 2.25rem;
  min-height: 2.25rem;
  padding: 0.375rem;
  border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: var(--md-sys-shape-medium);
  background: var(--md-sys-color-surface-container);
  color: var(--md-sys-color-on-surface);
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease;
}

.cropper-tool-btn:hover:not(:disabled) {
  background: var(--md-sys-color-surface-container-highest);
  border-color: var(--md-sys-color-outline);
}

.cropper-tool-btn:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}

.cropper-tool-btn:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}
</style>
