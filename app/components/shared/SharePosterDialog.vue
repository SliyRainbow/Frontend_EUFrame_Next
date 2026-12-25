<script setup lang="ts">
/**
 * 无遮罩纯邮票分享浮层：
 * - 无全屏暗色遮罩、无顶部切换栏与关闭按钮，邮票自动跟随当前站点主题配色悬浮于页面中央，点击空白处或按 Esc 即刻收起；
 * - 底部采用跟随主题色阶的纯图标悬浮胶囊栏（复制链接 / 系统分享 / 复制图片 / 保存海报）。
 */
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useColorMode, useI18n, useRuntimeConfig } from '#imports'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import type { SharePosterPayload, SharePosterTheme } from '../../composables/ui/useSharePoster'
import { renderSharePoster, type RenderedSharePoster } from '../../utils/sharePosterRenderer'

const props = defineProps<{
  open: boolean
  payload: SharePosterPayload | null
}>()

const emit = defineEmits<{
  close: []
}>()

const { t } = useI18n()
const colorMode = useColorMode()
const runtimeConfig = useRuntimeConfig()
const feedback = useFeedback()
const { site } = useSiteSettings()

const overlayRef = ref<HTMLElement | null>(null)
let previousActiveElement: HTMLElement | null = null

const posterTheme = computed<SharePosterTheme>(() => (colorMode.value === 'dark' ? 'dark' : 'light'))
const rendering = ref(false)
const renderFailed = ref(false)
const rendered = shallowRef<RenderedSharePoster | null>(null)
let activeAbort: AbortController | null = null
let lastRenderedSignature = ''

const apiBase = computed(() => runtimeConfig.public.apiBase as string | undefined)

const shareUrl = computed(() => {
  const explicit = props.payload?.url?.trim()
  if (explicit) return explicit
  return typeof window !== 'undefined' ? window.location.href : ''
})

const renderSignature = computed(() => {
  if (!props.open || !props.payload) return ''
  return JSON.stringify([
    props.payload.kind,
    props.payload.title,
    shareUrl.value,
    props.payload.coverUrl ?? '',
    props.payload.authorName ?? '',
    props.payload.authorAvatarUrl ?? '',
    props.payload.summary ?? '',
    props.payload.priceLabel ?? '',
    props.payload.publishedAt ?? '',
    posterTheme.value,
    site.value.siteName?.trim() || '',
    site.value.logoUrl?.trim() || ''
  ])
})

const supportsNativeShare = computed(() =>
  typeof navigator !== 'undefined' && typeof navigator.share === 'function'
)

function revokeCurrentPoster() {
  if (rendered.value?.dataUrl) {
    URL.revokeObjectURL(rendered.value.dataUrl)
  }
  rendered.value = null
  lastRenderedSignature = ''
}

function cancelActiveRender() {
  if (activeAbort) {
    activeAbort.abort()
    activeAbort = null
  }
}

async function predecodeBlobImage(blobUrl: string): Promise<void> {
  if (typeof Image === 'undefined') return
  const preloader = new Image()
  preloader.decoding = 'async'
  preloader.src = blobUrl
  if (typeof preloader.decode === 'function') {
    await preloader.decode().catch(() => undefined)
  }
}

async function generatePoster(force = false) {
  if (!props.open || !props.payload || typeof document === 'undefined') return
  const signature = renderSignature.value
  if (!force && signature && signature === lastRenderedSignature && rendered.value) return

  cancelActiveRender()
  const controller = new AbortController()
  activeAbort = controller
  rendering.value = true
  renderFailed.value = false

  try {
    const next = await renderSharePoster({
      payload: {
        ...props.payload,
        url: shareUrl.value
      },
      site: {
        siteName: site.value.siteName?.trim() || 'EUFrame',
        slogan: site.value.slogan?.trim() || '',
        logoUrl: site.value.logoUrl?.trim() || ''
      },
      labels: {
        scanHint: t('sharePoster.scanHint'),
        anonymousAuthor: t('sharePoster.anonymousAuthor'),
        emptyExcerpt: t('sharePoster.emptyExcerpt')
      },
      theme: posterTheme.value,
      apiBase: apiBase.value,
      signal: controller.signal
    })
    if (controller.signal.aborted) {
      URL.revokeObjectURL(next.dataUrl)
      return
    }
    await predecodeBlobImage(next.dataUrl)
    if (controller.signal.aborted) {
      URL.revokeObjectURL(next.dataUrl)
      return
    }
    const previousUrl = rendered.value?.dataUrl
    rendered.value = next
    lastRenderedSignature = signature
    if (previousUrl && previousUrl !== next.dataUrl) {
      requestAnimationFrame(() => URL.revokeObjectURL(previousUrl))
    }
  } catch {
    if (controller.signal.aborted) return
    renderFailed.value = true
  } finally {
    if (activeAbort === controller) {
      activeAbort = null
      rendering.value = false
    }
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    emit('close')
    return
  }
  if (event.key !== 'Tab') return
  const overlay = overlayRef.value
  if (!overlay) return
  const controls = [...overlay.querySelectorAll<HTMLElement>('a[href], button, [tabindex]:not([tabindex="-1"])')]
    .filter(control => !control.hasAttribute('disabled') && control.getClientRects().length > 0)
  const first = controls[0]
  const last = controls.at(-1)
  if (!first || !last) {
    event.preventDefault()
    overlay.focus()
  } else if (event.shiftKey && (document.activeElement === first || document.activeElement === overlay)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === overlay)) {
    event.preventDefault()
    first.focus()
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (typeof document === 'undefined') return
    if (isOpen) {
      previousActiveElement = document.activeElement instanceof HTMLElement ? document.activeElement : null
      void generatePoster()
      void nextTick(() => {
        overlayRef.value?.focus()
      })
    } else {
      cancelActiveRender()
      revokeCurrentPoster()
      renderFailed.value = false
      previousActiveElement?.focus?.()
      previousActiveElement = null
    }
  },
  { immediate: true }
)

watch(renderSignature, (nextSig, prevSig) => {
  if (props.open && props.payload && nextSig && nextSig !== prevSig) {
    void generatePoster()
  }
})

onBeforeUnmount(() => {
  cancelActiveRender()
  revokeCurrentPoster()
})

function buildPosterFilename(): string {
  const brand = (site.value.siteName || 'EUFrame').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 20)
  const rawTitle = (props.payload?.title || 'poster').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 40)
  return `${brand}-${rawTitle || 'poster'}.png`
}

function downloadPoster() {
  if (!rendered.value) return
  const anchor = document.createElement('a')
  anchor.href = rendered.value.dataUrl
  anchor.download = buildPosterFilename()
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  feedback.success(t('sharePoster.savedPoster'))
}

async function copyPosterImage() {
  if (!rendered.value) return
  const ClipboardItemCtor = typeof window !== 'undefined'
    ? (window as Window & { ClipboardItem?: typeof ClipboardItem }).ClipboardItem
    : undefined
  if (!ClipboardItemCtor || !navigator.clipboard?.write) {
    downloadPoster()
    feedback.info(t('sharePoster.copyImageUnsupported'))
    return
  }
  try {
    await navigator.clipboard.write([new ClipboardItemCtor({ 'image/png': rendered.value.blob })])
    feedback.success(t('sharePoster.copiedImage'))
  } catch {
    downloadPoster()
    feedback.info(t('sharePoster.copyImageUnsupported'))
  }
}

async function copyShareLink() {
  const url = shareUrl.value
  if (!url) return
  const shareText = props.payload?.title ? `${props.payload.title} ${url}` : url
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(shareText)
    } else {
      const textarea = document.createElement('textarea')
      textarea.value = shareText
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      textarea.remove()
    }
    feedback.success(t('sharePoster.copiedLink'))
  } catch {
    // Silent when clipboard access is denied by browser environment
  }
}

async function invokeNativeShare() {
  if (!supportsNativeShare.value) return
  const title = props.payload?.title || site.value.siteName || undefined
  const url = shareUrl.value
  try {
    if (rendered.value && typeof File !== 'undefined') {
      const file = new File([rendered.value.blob], buildPosterFilename(), { type: 'image/png' })
      const navWithCanShare = navigator as Navigator & { canShare?: (data: ShareData) => boolean }
      if (navWithCanShare.canShare?.({ files: [file] })) {
        await navigator.share({ title, url, files: [file] })
        return
      }
    }
    await navigator.share({ title, url })
  } catch {
    // Ignore user-cancelled share sheet AbortError
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="poster-float">
      <div
        v-if="open"
        ref="overlayRef"
        role="dialog"
        aria-modal="true"
        :aria-label="t('sharePoster.dialogTitle')"
        tabindex="-1"
        data-testid="share-poster-dialog"
        class="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-3.5 p-4 outline-none select-none"
        @click.self="emit('close')"
        @keydown="handleKeydown"
      >
        <!-- 独立的全屏暗化毛玻璃层：与前景 3x 高分屏邮票图像分离合成层，杜绝底层 WebGL 重绘引发前景重光栅化发虚 -->
        <div
          aria-hidden="true"
          class="absolute inset-0 bg-black/58 backdrop-blur-xs"
          @click="emit('close')"
        />

        <!-- 中央仅悬浮邮票本体（立体投影已在 3x Canvas 内原生绘制，不再叠加冗余 CSS filter） -->
        <div
          data-testid="share-poster-preview-stage"
          class="relative z-10 flex max-h-[78dvh] w-full max-w-md items-center justify-center"
          @click.self="emit('close')"
        >
          <img
            v-if="rendered"
            data-testid="share-poster-image"
            :src="rendered.dataUrl"
            :alt="payload?.title || t('sharePoster.dialogTitle')"
            class="block max-h-[78dvh] w-auto max-w-[min(90vw,404px)] object-contain"
          >

          <div
            v-else-if="rendering"
            data-testid="share-poster-loading"
            class="pointer-events-none flex flex-col items-center justify-center gap-2.5 py-16 text-xs text-white/85"
          >
            <span class="size-7 animate-spin rounded-full border-2 border-white/90 border-r-transparent" />
            <span>{{ t('sharePoster.generating') }}</span>
          </div>

          <div
            v-else-if="renderFailed"
            class="flex flex-col items-center gap-3 py-12 text-center text-xs text-white/90"
          >
            <UIcon name="i-lucide-alert-circle" class="size-6 text-amber-300" />
            <p>{{ t('sharePoster.generateFailed') }}</p>
            <button
              type="button"
              class="rounded-full bg-white/18 px-4 py-1.5 font-medium text-white backdrop-blur-md transition-colors hover:bg-white/28"
              @click="generatePoster(true)"
            >
              {{ t('sharePoster.retry') }}
            </button>
          </div>
        </div>

        <!-- 底部纯图标毛玻璃悬浮胶囊栏 -->
        <div
          data-testid="share-poster-dock"
          class="relative z-10 inline-flex items-center gap-1.5 rounded-full bg-[var(--md-sys-color-surface-container-high)]/92 p-1.5 shadow-[0_12px_32px_rgba(15,12,24,0.2)] ring-1 ring-[var(--md-sys-color-outline-variant)]/70 backdrop-blur-md dark:shadow-[0_14px_36px_rgba(0,0,0,0.58)]"
        >
          <button
            type="button"
            data-testid="share-poster-copy-link"
            :title="t('sharePoster.copyLink')"
            :aria-label="t('sharePoster.copyLink')"
            class="grid size-10 shrink-0 place-items-center rounded-full text-[var(--md-sys-color-on-surface)] transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)]"
            @click="copyShareLink"
          >
            <UIcon name="i-lucide-link" class="size-[18px]" />
          </button>

          <button
            v-if="supportsNativeShare"
            type="button"
            data-testid="share-poster-native-share"
            :title="t('sharePoster.nativeShare')"
            :aria-label="t('sharePoster.nativeShare')"
            class="grid size-10 shrink-0 place-items-center rounded-full text-[var(--md-sys-color-on-surface)] transition-colors hover:bg-[var(--md-sys-color-surface-container-highest)]"
            @click="invokeNativeShare"
          >
            <UIcon name="i-lucide-send" class="size-[18px]" />
          </button>

          <button
            type="button"
            data-testid="share-poster-copy-image"
            :disabled="!rendered || rendering"
            :title="t('sharePoster.copyImage')"
            :aria-label="t('sharePoster.copyImage')"
            class="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
            @click="copyPosterImage"
          >
            <UIcon name="i-lucide-copy" class="size-[18px]" />
          </button>

          <button
            type="button"
            data-testid="share-poster-download"
            :disabled="!rendered || rendering"
            :title="t('sharePoster.download')"
            :aria-label="t('sharePoster.download')"
            class="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] shadow-xs transition-opacity hover:opacity-92 disabled:cursor-not-allowed disabled:opacity-45"
            @click="downloadPoster"
          >
            <UIcon name="i-lucide-download" class="size-[18px]" />
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.poster-float-enter-active,
.poster-float-leave-active {
  transition: opacity 150ms ease;
}

.poster-float-enter-from,
.poster-float-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .poster-float-enter-active,
  .poster-float-leave-active {
    transition: none;
  }
}
</style>
