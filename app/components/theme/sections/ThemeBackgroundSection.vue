<script setup lang="ts">
/**
 * 整站背景：纯色、渐变、图案或自己上传的图片，以及背景透出多少、虚化多少。
 * 图片走站内小图上传（与头像、评论配图同一套格式与大小限制）。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import ThemeColorField from '../ThemeColorField.vue'
import ThemeOptionChips from '../ThemeOptionChips.vue'
import ThemeRangeField from '../ThemeRangeField.vue'
import { useFileUpload } from '../../../composables/ui/useFileUpload'
import { themeColors } from '../../../features/theme/model/palette'
import { patternLayer } from '../../../features/theme/model/patterns'
import {
  ANGLE_RANGE,
  BACKGROUND_PATTERNS,
  BACKGROUND_STYLES,
  BLUR_RANGE,
  IMAGE_FITS,
  IMAGE_POSITIONS,
  SHOW_THROUGH_RANGE,
  isThemeImageUrl,
  type BackgroundPattern,
  type BackgroundStyle,
  type ImageFit,
  type ImagePosition,
  type ThemeBackground,
  type ThemePalette
} from '../../../features/theme/model/settings'
import { isAbortError } from '../../../utils/abortError'
import { resolveErrorMessage } from '../../../utils/errorMessage'

const props = defineProps<{ palette: ThemePalette | null }>()
const background = defineModel<ThemeBackground>('background', { required: true })

const { t } = useI18n()
const uploader = useFileUpload()
const fileInput = ref<HTMLInputElement | null>(null)
const uploadError = ref<string | null>(null)

const styleOptions = computed(() => BACKGROUND_STYLES.map(value => ({ value, label: t(`theme.background.styles.${value}`) })))
const fitOptions = computed(() => IMAGE_FITS.map(value => ({ value, label: t(`theme.background.fits.${value}`) })))
const positionOptions = computed(() => IMAGE_POSITIONS.map(value => ({ value, label: t(`theme.background.positions.${value}`) })))

/** 图案缩略图用浅色模式的主色画 */
const patternColor = computed(() => (props.palette ? themeColors(props.palette)?.light.primary : null) ?? '#4f378b')

function patternPreview(pattern: BackgroundPattern): string {
  return `${patternLayer(pattern, patternColor.value, 'light')}, #ffffff`
}

/** 地址已过 isThemeImageUrl（不含引号、括号、空白），可以直接放进 url("…") */
const imagePreview = computed(() => (background.value.image ? `url("${background.value.image.url}")` : 'none'))

/** 换种类：渐变给一对由配色推出的颜色，图案给第一种，图片要等上传完才算选好。 */
function chooseStyle(style: BackgroundStyle) {
  const current = background.value
  if (style === 'GRADIENT') {
    const colors = props.palette ? themeColors(props.palette) : null
    background.value = {
      ...current,
      style,
      gradient: current.gradient ?? {
        from: colors?.light['primary-container'] ?? '#e9ddff',
        to: colors?.light['tertiary-container'] ?? '#ffd8e4',
        angle: ANGLE_RANGE.fallback
      }
    }
  } else if (style === 'PATTERN') {
    background.value = { ...current, style, pattern: current.pattern ?? BACKGROUND_PATTERNS[0]! }
  } else if (style === 'IMAGE') {
    if (current.image) background.value = { ...current, style }
    else pickImage()
  } else {
    background.value = { ...current, style }
  }
}

function update<K extends keyof ThemeBackground>(key: K, value: ThemeBackground[K]) {
  background.value = { ...background.value, [key]: value }
}

function pickImage() {
  if (uploader.uploading.value) return
  uploadError.value = null
  fileInput.value?.click()
}

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    // 主题只给自己看，用到的图也只给自己看
    const url = await uploader.upload(file, { visibility: 'private' })
    if (!isThemeImageUrl(url)) throw new Error(t('theme.background.imageRejected'))
    const image = background.value.image
    background.value = { ...background.value, style: 'IMAGE', image: { url, fit: image?.fit ?? 'COVER', position: image?.position ?? 'CENTER' } }
  } catch (reason) {
    if (isAbortError(reason)) return
    uploadError.value = resolveErrorMessage(reason, t, 'theme.background.uploadFailed')
  }
}
</script>

<template>
  <section data-testid="theme-background-section" class="space-y-5">
    <input ref="fileInput" data-testid="theme-background-image-file" type="file" class="hidden" :accept="uploader.accept.value" @change="onFile">
    <ThemeOptionChips
      :model-value="background.style"
      :options="styleOptions"
      :label="t('theme.background.style')"
      test-id-prefix="theme-background-style"
      @update:model-value="chooseStyle"
    />
    <!-- 第一次选图片时还不是图片背景（传上来才换），出错也要看得见，所以放在外面 -->
    <p v-if="uploadError" data-testid="theme-background-upload-error" role="alert" class="text-sm text-[var(--md-sys-color-error)]">
      {{ uploadError }}
    </p>

    <template v-if="background.style === 'GRADIENT' && background.gradient">
      <div
        data-testid="theme-background-gradient-preview"
        class="h-16 rounded-[var(--md-sys-shape-medium)]"
        :style="{ backgroundImage: `linear-gradient(${background.gradient.angle}deg, ${background.gradient.from}, ${background.gradient.to})` }"
      />
      <ThemeColorField
        :model-value="background.gradient.from"
        test-id="theme-background-gradient-from"
        :label="t('theme.background.gradientFrom')"
        @update:model-value="value => value && update('gradient', { ...background.gradient!, from: value })"
      />
      <ThemeColorField
        :model-value="background.gradient.to"
        test-id="theme-background-gradient-to"
        :label="t('theme.background.gradientTo')"
        @update:model-value="value => value && update('gradient', { ...background.gradient!, to: value })"
      />
      <ThemeRangeField
        :model-value="background.gradient.angle"
        test-id="theme-background-gradient-angle"
        :label="t('theme.background.gradientAngle')"
        :min="ANGLE_RANGE.min"
        :max="ANGLE_RANGE.max"
        :step="ANGLE_RANGE.step"
        suffix="°"
        @update:model-value="value => update('gradient', { ...background.gradient!, angle: value })"
      />
    </template>

    <div v-if="background.style === 'PATTERN'" class="grid grid-cols-4 gap-2">
      <button
        v-for="pattern in BACKGROUND_PATTERNS"
        :key="pattern"
        type="button"
        :data-testid="`theme-background-pattern-${pattern.toLowerCase()}`"
        :aria-pressed="background.pattern === pattern"
        :aria-label="t(`theme.background.patterns.${pattern}`)"
        :title="t(`theme.background.patterns.${pattern}`)"
        :class="[
          'h-14 rounded-[var(--md-sys-shape-small)] border-2 transition',
          background.pattern === pattern ? 'border-[var(--md-sys-color-primary)]' : 'border-[var(--md-sys-color-outline-variant)]'
        ]"
        :style="{ background: patternPreview(pattern) }"
        @click="update('pattern', pattern)"
      />
    </div>

    <div v-if="background.style === 'IMAGE'" class="space-y-3">
      <div
        v-if="background.image"
        data-testid="theme-background-image-preview"
        class="h-28 rounded-[var(--md-sys-shape-medium)] bg-cover bg-center"
        :style="{ backgroundImage: imagePreview }"
      />
      <md-outlined-button data-testid="theme-background-image-upload" :disabled="uploader.uploading.value || undefined" @click="pickImage">
        {{ uploader.uploading.value ? t('theme.background.uploading') : (background.image ? t('theme.background.replaceImage') : t('theme.background.uploadImage')) }}
      </md-outlined-button>
      <template v-if="background.image">
        <ThemeOptionChips
          :model-value="background.image.fit"
          :options="fitOptions"
          :label="t('theme.background.fit')"
          test-id-prefix="theme-background-fit"
          @update:model-value="(value: ImageFit) => update('image', { ...background.image!, fit: value })"
        />
        <ThemeOptionChips
          :model-value="background.image.position"
          :options="positionOptions"
          :label="t('theme.background.position')"
          test-id-prefix="theme-background-position"
          @update:model-value="(value: ImagePosition) => update('image', { ...background.image!, position: value })"
        />
      </template>
    </div>

    <template v-if="background.style !== 'PLAIN'">
      <ThemeRangeField
        :model-value="background.showThrough"
        test-id="theme-background-show-through"
        :label="t('theme.background.showThrough')"
        :min="SHOW_THROUGH_RANGE.min"
        :max="SHOW_THROUGH_RANGE.max"
        :step="SHOW_THROUGH_RANGE.step"
        suffix="%"
        @update:model-value="value => update('showThrough', value)"
      />
      <ThemeRangeField
        :model-value="background.blur"
        test-id="theme-background-blur"
        :label="t('theme.background.blur')"
        :min="BLUR_RANGE.min"
        :max="BLUR_RANGE.max"
        :step="BLUR_RANGE.step"
        suffix="px"
        @update:model-value="value => update('blur', value)"
      />
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('theme.background.legibilityHint') }}
      </p>
    </template>
  </section>
</template>
