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

const cropperRef = ref<InstanceType<typeof Cropper> | null>(null)
const objectUrl = ref<string | null>(null)
const submitting = ref(false)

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
      (blob) => blob ? resolve(blob) : reject(new Error('裁剪失败')),
      mime,
      quality
    )
  })
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      data-testid="cropper-dialog"
      class="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"
      @click.self="close"
    >
      <section
        class="flex w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white dark:bg-slate-900"
      >
        <header class="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <h2 class="text-base font-semibold text-slate-900 dark:text-slate-100">{{ dialogTitle }}</h2>
          <button
            type="button"
            class="grid size-9 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            :aria-label="t('common.close')"
            @click="close"
          >
            <UIcon name="i-lucide-x" class="size-5" />
          </button>
        </header>

        <div class="bg-slate-50 dark:bg-slate-950">
          <Cropper
            v-if="objectUrl"
            ref="cropperRef"
            :src="objectUrl"
            :stencil-props="{ aspectRatio }"
            class="h-[60vh] max-h-[480px] w-full"
            image-restriction="stencil"
          />
          <div
            v-else
            class="grid h-[60vh] max-h-[480px] place-items-center text-sm text-slate-400"
          >
            {{ t('common.cropper.empty') }}
          </div>
        </div>

        <footer class="flex items-center justify-end gap-2.5 border-t border-slate-100 px-5 py-4 dark:border-slate-800">
          <button
            type="button"
            class="h-10 rounded-lg border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            @click="close"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            :disabled="!objectUrl || submitting"
        class="h-10 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
            @click="confirm"
          >
            {{ submitting ? t('common.cropper.processing') : t('common.cropper.confirm') }}
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>
