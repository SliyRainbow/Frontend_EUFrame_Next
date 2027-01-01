<script setup lang="ts">
/**
 * 账户中心顶部 hero
 */
import { computed, defineAsyncComponent, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useI18n, useRouter } from '#imports'
import FormErrorAlert from '../ui/FormErrorAlert.vue'
import ProfileHero from '../user/ProfileHero.vue'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useFileUpload } from '../../composables/ui/useFileUpload'
import type { UserProfileVO } from '../../features/user/api/profile'
import { isAbortError } from '../../utils/abortError'
import { resolveErrorMessage } from '../../utils/errorMessage'
import { UI_TRANSITION_MS } from '../../utils/uiMotion'

const ImageCropperDialog = defineAsyncComponent(() => import('../shared/ImageCropperDialog.vue'))

const props = defineProps<{
  profile: UserProfileVO | null
}>()

const { t } = useI18n()
const router = useRouter()
const { update } = useCurrentUserProfile()
const { upload } = useFileUpload()
const feedback = useFeedback()

type UploadMode = 'avatar' | 'banner'

const avatarInput = ref<HTMLInputElement | null>(null)
const bannerInput = ref<HTMLInputElement | null>(null)
const bannerMenuRef = ref<HTMLElement | null>(null)
const bannerMenuTriggerRef = ref<HTMLButtonElement | null>(null)
const bannerMenuId = `account-banner-menu-${useId().replaceAll(':', '')}`
const uploadErrorId = `account-hero-upload-error-${useId().replaceAll(':', '')}`
const cropOpen = ref(false)
const cropMode = ref<UploadMode>('avatar')
const pickedFile = ref<File | null>(null)
const uploadError = ref<string | null>(null)
const uploadErrorSequence = ref(0)
const uploadingMode = ref<UploadMode | null>(null)
const bannerMenuOpen = ref(false)

const cropAspectRatio = computed(() => cropMode.value === 'avatar' ? 1 : 16 / 5)
const cropTitle = computed(() => cropMode.value === 'avatar'
  ? t('common.uploader.cropAvatarTitle')
  : t('common.uploader.cropBannerTitle'))
const cropMaxSize = computed(() => cropMode.value === 'avatar' ? 512 : 2048)

/** 兜底用一个最小占位 profile，让 ProfileHero 在 SSR / loading 时也能渲染骨架。 */
const heroProfile = computed(() => props.profile ?? {
  id: 0,
  nickname: t('account.profile.unsetNickname'),
  avatar: null,
  banner: null,
  bio: null,
  ipLocation: null,
  level: 0
})

function pickAvatar() {
  if (uploadingMode.value) return
  uploadError.value = null
  cropMode.value = 'avatar'
  avatarInput.value?.click()
}

function pickBanner() {
  if (uploadingMode.value) {
    bannerMenuOpen.value = false
    return
  }
  uploadError.value = null
  bannerMenuOpen.value = false
  cropMode.value = 'banner'
  bannerInput.value?.click()
}

function handleBannerMenuFocusOut(event: FocusEvent) {
  if (!bannerMenuOpen.value) return
  const nextFocused = event.relatedTarget as Node | null
  if (nextFocused && bannerMenuRef.value?.contains(nextFocused)) return
  bannerMenuOpen.value = false
}

function handleBannerMenuEscape(event: KeyboardEvent) {
  if (!bannerMenuOpen.value) return
  event.preventDefault()
  bannerMenuOpen.value = false
  bannerMenuTriggerRef.value?.focus({ preventScroll: true })
}

function handleDocumentPointerDown(event: PointerEvent) {
  const target = event.target as Node | null
  if (target && bannerMenuRef.value?.contains(target)) return
  bannerMenuOpen.value = false
}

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

watch(bannerMenuOpen, (isOpen) => {
  if (typeof document === 'undefined') return
  if (isOpen) document.addEventListener('pointerdown', handleDocumentPointerDown)
  else document.removeEventListener('pointerdown', handleDocumentPointerDown)
})

onBeforeUnmount(() => {
  clearPickedFileTimerIfPending()
  if (typeof document !== 'undefined') document.removeEventListener('pointerdown', handleDocumentPointerDown)
})

function onFilePicked(event: Event, mode: UploadMode) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  clearPickedFileTimerIfPending()
  cropMode.value = mode
  pickedFile.value = file
  cropOpen.value = true
}

async function onCropped(blob: Blob) {
  const mode = cropMode.value
  uploadingMode.value = mode
  try {
    const url = await upload(new File([blob], `${mode}.jpg`, { type: blob.type }))
    await update(mode === 'avatar' ? { avatar: url } : { banner: url })
    feedback.success(t(mode === 'avatar' ? 'feedback.actions.avatarUpdated' : 'feedback.actions.bannerUpdated'))
  } catch (err) {
    if (isAbortError(err)) return
    // hero 下方已用 FormErrorAlert 展示 uploadError；标 silent 让全局钩子跳过 toast，避免重复。
    if (err && typeof err === 'object' && 'silent' in err) {
      ;(err as { silent: boolean }).silent = true
    }
    uploadError.value = resolveErrorMessage(err, t, 'account.profile.errors.uploadFailed')
    uploadErrorSequence.value += 1
  } finally {
    clearPickedFileTimerIfPending()
    pickedFile.value = null
    uploadingMode.value = null
  }
}

function viewProfile() {
  if (!props.profile) return
  void router.push(`/user/${props.profile.id}`)
}
</script>

<template>
  <div data-testid="account-hero">
    <ProfileHero
      :profile="heroProfile"
      avatar-clickable
      :avatar-disabled="uploadingMode !== null"
      empty-bio-key="account.hero.emptyBio"
      unknown-location-key="account.hero.unknownLocation"
      @avatar-click="pickAvatar"
    >
      <template #banner-actions>
        <div
          v-if="uploadingMode === 'banner'"
          class="inline-flex items-center gap-1.5 rounded-md bg-black/60 px-2 py-1 text-xs text-white"
        >
          <UIcon name="i-lucide-loader-2" class="size-3 animate-spin" aria-hidden="true" />
          {{ t('common.saving') }}
        </div>

        <div
          ref="bannerMenuRef"
          class="relative"
          @focusout="handleBannerMenuFocusOut"
          @keydown.escape="handleBannerMenuEscape"
        >
          <button
            ref="bannerMenuTriggerRef"
            type="button"
            :aria-label="t('common.menu')"
            aria-haspopup="menu"
            :aria-expanded="bannerMenuOpen"
            :aria-controls="bannerMenuId"
            class="inline-flex size-8 items-center justify-center rounded-md bg-black/30 text-white backdrop-blur-sm transition hover:bg-black/40"
            @click.stop="bannerMenuOpen = !bannerMenuOpen"
          >
            <UIcon name="i-lucide-more-horizontal" class="size-4" aria-hidden="true" />
          </button>
          <Transition name="ui-popover">
            <div
              v-if="bannerMenuOpen"
              :id="bannerMenuId"
              data-origin="top-end"
              class="absolute right-0 top-10 z-10 w-44 overflow-hidden rounded-md border border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900"
            >
              <button
                type="button"
                class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                @click="pickBanner"
              >
                <UIcon name="i-lucide-image-up" class="size-4" aria-hidden="true" />
                {{ t('account.hero.changeBanner') }}
              </button>
            </div>
          </Transition>
        </div>
      </template>

      <template #avatar-overlay>
        <div
          class="absolute inset-0 flex items-center justify-center bg-transparent text-[var(--ef-on-scrim)] opacity-0 transition group-hover:bg-[var(--ef-scrim-hover)] group-hover:opacity-100 group-focus-visible:bg-[var(--ef-scrim-hover)] group-focus-visible:opacity-100"
        >
          <UIcon
            :name="uploadingMode === 'avatar' ? 'i-lucide-loader-2' : 'i-lucide-camera'"
            :class="['size-6', uploadingMode === 'avatar' ? 'animate-spin' : '']"
            aria-hidden="true"
          />
        </div>
      </template>

      <template #aside-actions>
        <button
          type="button"
          class="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          @click="viewProfile"
        >
          <UIcon name="i-lucide-external-link" class="size-3.5" aria-hidden="true" />
          {{ t('account.hero.viewProfile') }}
        </button>
      </template>
    </ProfileHero>

    <FormErrorAlert
      :id="uploadErrorId"
      :message="uploadError"
      :announcement-key="uploadErrorSequence"
      variant="inline"
      :class="uploadError ? 'mt-2 rounded-md bg-red-50 px-3 py-2 !text-red-600 dark:bg-red-950/40 dark:!text-red-300' : undefined"
    />

    <input
      ref="avatarInput"
      type="file"
      accept="image/*"
      class="hidden"
      @change="onFilePicked($event, 'avatar')"
    >
    <input
      ref="bannerInput"
      type="file"
      accept="image/*"
      class="hidden"
      @change="onFilePicked($event, 'banner')"
    >
    <ImageCropperDialog
      v-if="cropOpen || Boolean(pickedFile)"
      v-model:open="cropOpen"
      :file="pickedFile"
      :aspect-ratio="cropAspectRatio"
      :title="cropTitle"
      output-mime="image/jpeg"
      :max-output-size="cropMaxSize"
      @cropped="onCropped"
    />
  </div>
</template>
