<script setup lang="ts">
/**
 * 账户中心顶部 hero——给"自己"看的那种。
 *
 * 视觉骨架来自 [ProfileHero](../shared/ProfileHero.vue)；这里只往三个 slot 里塞
 * account 专属交互：
 *   - banner-actions ：banner 右上"⋯"菜单（更换封面） + 上传中提示
 *   - avatar-overlay ：头像 hover 蒙层（相机/loading 图标）
 *   - aside-actions  ：名片右侧"个人主页"按钮
 *
 * 上传逻辑（pickedFile / cropOpen / cropMode / useFileUpload）全部留在本组件——
 * 是 account 页面的私事，公开主页 ProfileHero 不需要也不该有。
 */
import { computed, ref } from 'vue'
import { useI18n, useRouter } from '#imports'
import ImageCropperDialog from '../shared/ImageCropperDialog.vue'
import ProfileHero from '../shared/ProfileHero.vue'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useFileUpload } from '../../composables/ui/useFileUpload'
import type { UserProfileVO } from '../../services/user/profile'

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
const cropOpen = ref(false)
const cropMode = ref<UploadMode>('avatar')
const pickedFile = ref<File | null>(null)
const uploadError = ref<string | null>(null)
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
  if (uploadingMode.value) return
  uploadError.value = null
  bannerMenuOpen.value = false
  cropMode.value = 'banner'
  bannerInput.value?.click()
}

function onFilePicked(event: Event, mode: UploadMode) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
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
    // hero 下方已用 <p> 展示 uploadError；标 silent 让全局钩子跳过 toast，避免重复。
    if (err && typeof err === 'object' && 'silent' in err) {
      ;(err as { silent: boolean }).silent = true
    }
    uploadError.value = err instanceof Error ? err.message : t('account.profile.errors.uploadFailed')
  } finally {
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
          <UIcon name="i-lucide-loader-2" class="size-3 animate-spin" />
          {{ t('common.saving') }}
        </div>

        <div class="relative">
          <button
            type="button"
            :aria-label="t('common.menu')"
            class="inline-flex size-8 items-center justify-center rounded-md bg-black/30 text-white backdrop-blur-sm transition hover:bg-black/40"
            @click.stop="bannerMenuOpen = !bannerMenuOpen"
            @blur="bannerMenuOpen = false"
          >
            <UIcon name="i-lucide-more-horizontal" class="size-4" />
          </button>
          <div
            v-if="bannerMenuOpen"
            class="absolute right-0 top-10 z-10 w-44 overflow-hidden rounded-md border border-slate-100 bg-white shadow-lg dark:border-slate-800 dark:bg-slate-900"
            @mousedown.prevent
          >
            <button
              type="button"
              class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
              @click="pickBanner"
            >
              <UIcon name="i-lucide-image-up" class="size-4" />
              {{ t('account.hero.changeBanner') }}
            </button>
          </div>
        </div>
      </template>

      <template #avatar-overlay>
        <div
          class="absolute inset-0 flex items-center justify-center bg-slate-950/0 text-white opacity-0 transition group-hover:bg-slate-950/40 group-hover:opacity-100"
        >
          <UIcon
            :name="uploadingMode === 'avatar' ? 'i-lucide-loader-2' : 'i-lucide-camera'"
            :class="['size-6', uploadingMode === 'avatar' ? 'animate-spin' : '']"
          />
        </div>
      </template>

      <template #aside-actions>
        <button
          type="button"
          class="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          @click="viewProfile"
        >
          <UIcon name="i-lucide-external-link" class="size-3.5" />
          {{ t('account.hero.viewProfile') }}
        </button>
      </template>
    </ProfileHero>

    <p
      v-if="uploadError"
      class="mt-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-950/40 dark:text-red-300"
    >
      {{ uploadError }}
    </p>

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
