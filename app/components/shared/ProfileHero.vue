<script setup lang="ts">
/**
 * 公共"用户名片头部"骨架。
 *
 * 响应式布局自适应：
 * - 移动端：Banner 拥有充足高度（aspect-[16/7] / min-h-[9.5rem]），头像自然下移下沉，信息居中清晰对齐；
 * - 桌面端：宽幅 Banner（aspect-[16/4]），头像与资料横向左右两翼排布；
 *
 * 不持任何业务状态。差异点全部由父组件通过 slot/emit 注入：
 *   - banner-actions：banner 右上角操作组（关注/私信、换背景等）
 *   - avatar-overlay：头像 hover 蒙层（换头像 hover 效果等）
 *   - aside-actions ：名片操作按钮（"关注/私信"、"用户中心"等）
 *   - @avatar-click ：头像被点击
 *
 * 资料里带着装扮时，头像外圈画头像框、昵称旁挂头衔（主题不在这里，它对整站生效）。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import LevelBadge from './LevelBadge.vue'
import AvatarFrameOverlay from '../decoration/AvatarFrameOverlay.vue'
import UserTitleBadge from '../decoration/UserTitleBadge.vue'
import { safeImageUrl } from '../../composables/ui/useSafeUrl'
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

const joinedDate = computed(() => props.profile.createdAt?.slice(0, 10) ?? '')
const avatarUrl = computed(() => safeImageUrl(props.profile.avatar))
const avatarFrame = computed(() => props.profile.decorations?.avatarFrame ?? null)
const title = computed(() => props.profile.decorations?.title ?? null)

function onAvatarClick() {
  if (props.avatarDisabled) return
  if (props.avatarClickable) emit('avatar-click')
}
</script>

<template>
  <article
    data-testid="profile-hero"
    class="overflow-hidden rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] shadow-xs dark:border-slate-800"
  >
    <!-- Banner 横幅（移动端保底 h-36 ~ aspect-[16/7]，桌面端宽幅 16:4） -->
    <section
      data-testid="profile-hero-banner"
      class="profile-hero-banner relative bg-[var(--md-sys-color-surface-container-highest)] overflow-hidden"
    >
      <img
        v-if="profile.banner"
        :src="safeImageUrl(profile.banner)"
        :alt="profile.nickname"
        class="h-full w-full object-cover"
      >
      <div
        v-else
        class="h-full w-full bg-[var(--md-sys-color-surface-container-highest)]"
      />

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
              'group relative size-full overflow-hidden rounded-full ring-4 ring-white shadow-lg bg-[var(--md-sys-color-primary-container)] dark:ring-slate-900',
              avatarClickable ? 'transition hover:ring-blue-400 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60' : ''
            ]"
            @click="onAvatarClick"
          >
            <img
              v-if="avatarUrl"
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
            <span class="inline-flex items-center gap-1 font-mono">
              <UIcon name="i-lucide-hash" class="size-3.5 opacity-70" />
              {{ t('userHome.uid') }}: {{ profile.id }}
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
  aspect-ratio: 16 / 7;
  min-height: 9.5rem;
}

@media (min-width: 640px) {
  .profile-hero-banner {
    aspect-ratio: 16 / 4;
    min-height: 12rem;
  }
}
</style>
