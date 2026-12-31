<script setup lang="ts">
/**
 * 响应式个人资料头部，展示横幅、头像、昵称及装扮。
 *
 * 业务操作由插槽和事件注入，组件负责共用布局。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import LevelBadge from '../shared/LevelBadge.vue'
import AvatarFrameOverlay from '../decoration/AvatarFrameOverlay.vue'
import UserTitleBadge from '../decoration/UserTitleBadge.vue'
import { safeImageUrl } from '../../utils/safeUrl'
import { vImageFailure } from '../../utils/imageFailure'
import type { Appearance } from '../../features/decoration/model/decoration'

interface ProfileLike {
  id: number | string
  nickname: string
  avatar?: string | null
  banner?: string | null
  bio?: string | null
  ipLocation?: string | null
  createdAt?: string
  birthdayMonthDay?: string | null
  level?: number
  decorations?: Pick<Appearance, 'avatarFrame' | 'title'> | null
}

const props = withDefaults(defineProps<{
  profile: ProfileLike
  /** 头像可点击时父组件传 true，启用 hover 蒙层与 cursor-pointer */
  avatarClickable?: boolean
  /** 头像禁用态（上传中等），传 true 时禁用点击 */
  avatarDisabled?: boolean
  /** bio 为空时的占位文案 i18n key，默认 userHome.unsetBio */
  emptyBioKey?: string
  /** 属地为空时的占位文案 i18n key，默认 userHome.unknownLocation */
  unknownLocationKey?: string
}>(), {
  emptyBioKey: 'userHome.unsetBio',
  unknownLocationKey: 'userHome.unknownLocation'
})

const emit = defineEmits<{
  'avatar-click': []
}>()

const { t } = useI18n()

const failedBanner = ref('')
const failedAvatar = ref('')
const joinedDate = computed(() => props.profile.createdAt?.slice(0, 10) ?? '')
const bannerUrl = computed(() => safeImageUrl(props.profile.banner))
const avatarUrl = computed(() => safeImageUrl(props.profile.avatar))
const avatarFrame = computed(() => props.profile.decorations?.avatarFrame ?? null)
const title = computed(() => props.profile.decorations?.title ?? null)

/** Google Material 3 Expressive RoundedPolygon 装饰轮廓（无自定义横幅时的柔和几何画布） */
const M3_HERO_COOKIE = 'M77.6 40L77.08 41.62L75.66 43.12L73.71 44.44L71.71 45.59L70.15 46.68L69.36 47.87L69.45 49.29L70.26 51.01L71.41 53.01L72.45 55.13L72.92 57.14L72.56 58.8L71.3 59.94L69.33 60.53L66.97 60.7L64.67 60.7L62.77 60.86L61.5 61.5L60.86 62.77L60.7 64.67L60.7 66.97L60.53 69.33L59.94 71.3L58.8 72.56L57.14 72.92L55.13 72.45L53.01 71.41L51.01 70.26L49.29 69.45L47.87 69.36L46.68 70.15L45.59 71.71L44.44 73.71L43.12 75.66L41.62 77.08L40 77.6L38.38 77.08L36.88 75.66L35.56 73.71L34.41 71.71L33.32 70.15L32.13 69.36L30.71 69.45L28.99 70.26L26.99 71.41L24.87 72.45L22.86 72.92L21.2 72.56L20.06 71.3L19.47 69.33L19.3 66.97L19.3 64.67L19.14 62.77L18.5 61.5L17.23 60.86L15.33 60.7L13.03 60.7L10.67 60.53L8.7 59.94L7.44 58.8L7.08 57.14L7.55 55.13L8.59 53.01L9.74 51.01L10.55 49.29L10.64 47.87L9.85 46.68L8.29 45.59L6.29 44.44L4.34 43.12L2.92 41.62L2.4 40L2.92 38.38L4.34 36.88L6.29 35.56L8.29 34.41L9.85 33.32L10.64 32.13L10.55 30.71L9.74 28.99L8.59 26.99L7.55 24.87L7.08 22.86L7.44 21.2L8.7 20.06L10.67 19.47L13.03 19.3L15.33 19.3L17.23 19.14L18.5 18.5L19.14 17.23L19.3 15.33L19.3 13.03L19.47 10.67L20.06 8.7L21.2 7.44L22.86 7.08L24.87 7.55L26.99 8.59L28.99 9.74L30.71 10.55L32.13 10.64L33.32 9.85L34.41 8.29L35.56 6.29L36.88 4.34L38.38 2.92L40 2.4L41.62 2.92L43.12 4.34L44.44 6.29L45.59 8.29L46.68 9.85L47.87 10.64L49.29 10.55L51.01 9.74L53.01 8.59L55.13 7.55L57.14 7.08L58.8 7.44L59.94 8.7L60.53 10.67L60.7 13.03L60.7 15.33L60.86 17.23L61.5 18.5L62.77 19.14L64.67 19.3L66.97 19.3L69.33 19.47L71.3 20.06L72.56 21.2L72.92 22.86L72.45 24.87L71.41 26.99L70.26 28.99L69.45 30.71L69.36 32.13L70.15 33.32L71.71 34.41L73.71 35.56L75.66 36.88L77.08 38.38Z'
const M3_HERO_CLOVER = 'M34.3 22L34.37 22.65L34.59 23.32L34.94 24.05L35.39 24.85L35.91 25.73L36.46 26.7L36.99 27.76L37.47 28.89L37.86 30.08L38.11 31.3L38.2 32.52L38.1 33.7L37.8 34.8L37.31 35.79L36.64 36.64L35.79 37.31L34.8 37.8L33.7 38.1L32.52 38.2L31.3 38.11L30.08 37.86L28.89 37.47L27.76 36.99L26.7 36.46L25.73 35.91L24.85 35.39L24.05 34.94L23.32 34.59L22.65 34.37L22 34.3L21.35 34.37L20.68 34.59L19.95 34.94L19.15 35.39L18.27 35.91L17.3 36.46L16.24 36.99L15.11 37.47L13.92 37.86L12.7 38.11L11.48 38.2L10.3 38.1L9.2 37.8L8.21 37.31L7.36 36.64L6.69 35.79L6.2 34.8L5.9 33.7L5.8 32.52L5.89 31.3L6.14 30.08L6.53 28.89L7.01 27.76L7.54 26.7L8.09 25.73L8.61 24.85L9.06 24.05L9.41 23.32L9.63 22.65L9.7 22L9.63 21.35L9.41 20.68L9.06 19.95L8.61 19.15L8.09 18.27L7.54 17.3L7.01 16.24L6.53 15.11L6.14 13.92L5.89 12.7L5.8 11.48L5.9 10.3L6.2 9.2L6.69 8.21L7.36 7.36L8.21 6.69L9.2 6.2L10.3 5.9L11.48 5.8L12.7 5.89L13.92 6.14L15.11 6.53L16.24 7.01L17.3 7.54L18.27 8.09L19.15 8.61L19.95 9.06L20.68 9.41L21.35 9.63L22 9.7L22.65 9.63L23.32 9.41L24.05 9.06L24.85 8.61L25.73 8.09L26.7 7.54L27.76 7.01L28.89 6.53L30.08 6.14L31.3 5.89L32.52 5.8L33.7 5.9L34.8 6.2L35.79 6.69L36.64 7.36L37.31 8.21L37.8 9.2L38.1 10.3L38.2 11.48L38.11 12.7L37.86 13.92L37.47 15.11L36.99 16.24L36.46 17.3L35.91 18.27L35.39 19.15L34.94 19.95L34.59 20.68L34.37 21.35Z'
const M3_HERO_STAR = 'M23.4 12L23.27 12.74L22.88 13.43L22.26 14.04L21.47 14.54L20.55 14.9L19.58 15.14L18.61 15.26L17.72 15.3L16.94 15.3L16.31 15.3L15.84 15.37L15.54 15.54L15.37 15.84L15.3 16.31L15.3 16.94L15.3 17.72L15.26 18.61L15.14 19.58L14.9 20.55L14.54 21.47L14.04 22.26L13.43 22.88L12.74 23.27L12 23.4L11.26 23.27L10.57 22.88L9.96 22.26L9.46 21.47L9.1 20.55L8.86 19.58L8.74 18.61L8.7 17.72L8.7 16.94L8.7 16.31L8.63 15.84L8.46 15.54L8.16 15.37L7.69 15.3L7.06 15.3L6.28 15.3L5.39 15.26L4.42 15.14L3.45 14.9L2.53 14.54L1.74 14.04L1.12 13.43L0.73 12.74L0.6 12L0.73 11.26L1.12 10.57L1.74 9.96L2.53 9.46L3.45 9.1L4.42 8.86L5.39 8.74L6.28 8.7L7.06 8.7L7.69 8.7L8.16 8.63L8.46 8.46L8.63 8.16L8.7 7.69L8.7 7.06L8.7 6.28L8.74 5.39L8.86 4.42L9.1 3.45L9.46 2.53L9.96 1.74L10.57 1.12L11.26 0.73L12 0.6L12.74 0.73L13.43 1.12L14.04 1.74L14.54 2.53L14.9 3.45L15.14 4.42L15.26 5.39L15.3 6.28L15.3 7.06L15.3 7.69L15.37 8.16L15.54 8.46L15.84 8.63L16.31 8.7L16.94 8.7L17.72 8.7L18.61 8.74L19.58 8.86L20.55 9.1L21.47 9.46L22.26 9.96L22.88 10.57L23.27 11.26Z'

function onAvatarClick() {
  if (props.avatarDisabled) return
  if (props.avatarClickable) emit('avatar-click')
}
</script>

<template>
  <article
    data-testid="profile-hero"
    class="overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] shadow-xs"
  >
    <!-- Banner 横幅（移动端保底 h-36 ~ aspect-[16/7]，桌面端宽幅 16:4） -->
    <section
      data-testid="profile-hero-banner"
      class="profile-hero-banner relative bg-[var(--md-sys-color-surface-container-highest)] overflow-hidden"
    >
      <img
        v-if="bannerUrl && failedBanner !== bannerUrl"
        :key="bannerUrl"
        v-image-failure="source => { failedBanner = source }"
        loading="lazy"
        decoding="async"
        :src="bannerUrl"
        :alt="profile.nickname"
        class="h-full w-full object-cover"
      >
      <div
        v-else
        aria-hidden="true"
        class="relative h-full w-full overflow-hidden bg-gradient-to-br from-[var(--md-sys-color-primary-container)]/55 via-[var(--md-sys-color-surface-container)] to-[var(--md-sys-color-secondary-container)]/75 dark:from-[var(--md-sys-color-primary-container)]/25 dark:via-[var(--md-sys-color-surface-container)] dark:to-[var(--md-sys-color-tertiary-container)]/25"
      >
        <svg viewBox="0 0 80 80" class="pointer-events-none absolute -top-8 -right-6 size-44 text-[#ffe082] opacity-75 dark:opacity-18">
          <path :d="M3_HERO_COOKIE" fill="currentColor" />
        </svg>
        <svg viewBox="0 0 44 44" class="pointer-events-none absolute top-7 right-44 size-20 -rotate-12 text-[#f8bbd0] opacity-75 dark:opacity-20">
          <path :d="M3_HERO_CLOVER" fill="currentColor" />
        </svg>
        <div class="pointer-events-none absolute bottom-5 right-72 hidden h-7 w-20 -rotate-[22deg] rounded-full bg-[#c8e6c9] opacity-80 sm:block dark:opacity-20" />
        <svg viewBox="0 0 24 24" class="pointer-events-none absolute bottom-8 left-1/3 hidden size-10 text-[var(--md-sys-color-primary)] opacity-18 sm:block dark:opacity-25">
          <path :d="M3_HERO_STAR" fill="currentColor" />
        </svg>
        <div class="pointer-events-none absolute -bottom-10 left-12 size-36 rounded-full bg-[var(--md-sys-color-primary-container)]/45 dark:opacity-25" />
      </div>

      <div class="absolute right-3 top-3 flex flex-wrap items-center gap-2 sm:right-5 sm:top-5 z-10">
        <slot name="banner-actions" />
      </div>
    </section>

    <!-- 资料区（移动端下沉居中，桌面端优雅左右展开） -->
    <section class="relative px-4 pb-5 sm:px-6 sm:pb-6">
      <div class="flex flex-col items-center text-center sm:flex-row sm:items-end sm:text-left gap-3.5 sm:gap-5">
        <!-- 头像主体；头像框画在外面一圈，所以外层不裁切 -->
        <div class="relative -mt-12 sm:-mt-16 size-24 sm:size-32 shrink-0">
          <component
            :is="avatarClickable ? 'button' : 'div'"
            :type="avatarClickable ? 'button' : undefined"
            :disabled="avatarClickable && avatarDisabled ? true : undefined"
            :aria-label="avatarClickable ? t('common.uploader.pickAvatar') : undefined"
            :class="[
              'group relative size-full overflow-hidden rounded-full ring-4 ring-white shadow-lg bg-[var(--md-sys-color-primary-container)] dark:ring-[var(--md-sys-color-surface-container-low)]',
              avatarClickable ? 'transition hover:ring-blue-400 focus-visible:ring-blue-400 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60' : ''
            ]"
            @click="onAvatarClick"
          >
            <img
              v-if="avatarUrl && failedAvatar !== avatarUrl"
              :key="avatarUrl"
              v-image-failure="source => { failedAvatar = source }"
              loading="lazy"
              decoding="async"
              :src="avatarUrl"
              :alt="profile.nickname"
              class="h-full w-full object-cover"
            >
            <div v-else class="grid h-full w-full place-items-center bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
              <UIcon name="i-lucide-user" class="size-12 opacity-60" />
            </div>
            <slot name="avatar-overlay" />
          </component>
          <AvatarFrameOverlay :src="avatarFrame?.imageUrl" />
        </div>

        <!-- 用户文字与属性信息 -->
        <div class="min-w-0 flex-1 w-full pb-1">
          <div class="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <h1 class="truncate text-xl font-extrabold text-[var(--md-sys-color-on-surface)] sm:text-2xl">
              {{ profile.nickname }}
            </h1>
            <LevelBadge v-if="profile.level !== undefined" :level="profile.level" size="md" />
            <UserTitleBadge :title="title" />
          </div>

          <div class="mt-2 flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <span class="inline-flex items-center gap-1">
              <UIcon name="i-lucide-hash" class="size-3.5 opacity-70" />
              <span>{{ t('userHome.uid') }}: <span class="font-mono tabular-nums">{{ profile.id }}</span></span>
            </span>
            <span class="hidden h-3 w-px bg-slate-200 dark:bg-slate-700 sm:inline-block" />
            <span class="inline-flex items-center gap-1">
              <UIcon name="i-lucide-map-pin" class="size-3.5 opacity-70" />
              {{ profile.ipLocation || t(unknownLocationKey) }}
            </span>
            <template v-if="joinedDate">
              <span class="hidden h-3 w-px bg-slate-200 dark:bg-slate-700 sm:inline-block" />
              <span class="inline-flex items-center gap-1">
                <UIcon name="i-lucide-calendar" class="size-3.5 opacity-70" />
                {{ t('userHome.joinedAt', { date: joinedDate }) }}
              </span>
            </template>
            <span v-if="profile.birthdayMonthDay && /^\d{2}-\d{2}$/.test(profile.birthdayMonthDay)" data-testid="profile-birthday" class="inline-flex items-center gap-1">
              {{ t('userHome.birthdayMonthDay', { month: Number(profile.birthdayMonthDay.slice(0, 2)), day: Number(profile.birthdayMonthDay.slice(3, 5)) }) }}
            </span>
          </div>

          <p
            :class="[
              'mt-2.5 line-clamp-2 text-xs sm:text-sm leading-relaxed max-w-2xl',
              profile.bio ? 'text-[var(--md-sys-color-on-surface-variant)]' : 'text-[var(--md-sys-color-on-surface-variant)] opacity-60'
            ]"
          >
            {{ profile.bio || t(emptyBioKey) }}
          </p>
        </div>

        <!-- 右侧/移动端下方操作按钮区 -->
        <div v-if="$slots['aside-actions']" class="w-full sm:w-auto flex justify-center sm:justify-end sm:self-end mt-2 sm:mt-0">
          <slot name="aside-actions" />
        </div>
      </div>
    </section>
  </article>
</template>

<style scoped>
.profile-hero-banner {
  width: 100%;
  height: 10.5rem;
}

@media (min-width: 640px) {
  .profile-hero-banner {
    height: clamp(12rem, 18vw, 15.5rem);
  }
}
</style>
