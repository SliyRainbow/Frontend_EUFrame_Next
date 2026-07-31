<script setup lang="ts">
/**
 * 公共"用户名片头部"骨架。
 *
 * 视觉：
 *   ┌─────────── 16:4 banner（slot:banner-actions 浮在右上） ───────────┐
 *   │                                                                  │
 *   ├──────┬─────────────────────────────────────────┬──────────────────┤
 *   │ 头像  │ 昵称 + 等级 / UID / 属地 / 加入时间 / bio │ slot:aside-actions │
 *   └──────┴─────────────────────────────────────────┴──────────────────┘
 *
 * 不持任何业务状态。差异点全部由父组件通过 slot/emit 注入：
 *   - banner-actions：banner 右上角操作组（关注/私信、⋯菜单等）
 *   - avatar-overlay：头像 hover 蒙层（换头像 hover 效果等）
 *   - aside-actions ：名片右侧按钮（"访问主页"等）
 *   - @avatar-click ：头像被点击；不监听就不触发 hover 蒙层之外的任何效果
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import LevelBadge from './LevelBadge.vue'
import { safeImageUrl, safeUrl } from '../../composables/ui/useSafeUrl'

interface ProfileLike {
  id: number | string
  nickname: string
  avatar?: string | null
  banner?: string | null
  bio?: string | null
  ipLocation?: string | null
  createdAt?: string
  level?: number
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

function onAvatarClick() {
  if (props.avatarDisabled) return
  if (props.avatarClickable) emit('avatar-click')
}
</script>

<template>
  <article
    data-testid="profile-hero"
    class="overflow-hidden rounded-lg border border-slate-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
  >
    <!-- banner -->
    <section
      data-testid="profile-hero-banner"
      class="relative bg-slate-100 dark:bg-slate-800"
      :style="{ aspectRatio: '16 / 4' }"
    >
      <img
        v-if="profile.banner"
        :src="safeUrl(profile.banner)"
        :alt="profile.nickname"
        class="h-full w-full object-cover"
      >
      <div
        v-else
        class="h-full w-full bg-slate-100 dark:bg-slate-800"
      />

      <div class="absolute right-3 top-3 flex flex-wrap items-center gap-2 sm:right-5 sm:top-5">
        <slot name="banner-actions" />
      </div>
    </section>

    <!-- 资料区 -->
    <section class="relative px-4 pb-4 sm:px-6 sm:pb-5">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-end">
        <component
          :is="avatarClickable ? 'button' : 'div'"
          :type="avatarClickable ? 'button' : undefined"
          :disabled="avatarClickable && avatarDisabled ? true : undefined"
          :aria-label="avatarClickable ? t('common.uploader.pickAvatar') : undefined"
          :class="[
            'group relative -mt-12 size-24 shrink-0 overflow-hidden rounded-full ring-4 ring-white shadow-md sm:-mt-16 sm:size-32 dark:ring-slate-900',
            avatarClickable ? 'transition hover:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-60 dark:hover:ring-blue-900' : ''
          ]"
          @click="onAvatarClick"
        >
          <img
            v-if="avatarUrl"
            :src="avatarUrl"
            :alt="profile.nickname"
            class="h-full w-full object-cover"
          >
          <div v-else class="grid h-full w-full place-items-center bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
            <UIcon name="i-lucide-user" class="size-12" />
          </div>
          <slot name="avatar-overlay" />
        </component>

        <div class="min-w-0 flex-1 pb-1">
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="truncate text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-2xl">
              {{ profile.nickname }}
            </h1>
            <LevelBadge v-if="profile.level !== undefined" :level="profile.level" size="md" />
          </div>

          <div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span class="inline-flex items-center gap-1">
              <UIcon name="i-lucide-hash" class="size-3" />
              {{ t('userHome.uid') }}: {{ profile.id }}
            </span>
            <span class="hidden h-3 w-px bg-slate-200 dark:bg-slate-700 sm:inline-block" />
            <span class="inline-flex items-center gap-1">
              <UIcon name="i-lucide-map-pin" class="size-3" />
              {{ profile.ipLocation || t(unknownLocationKey) }}
            </span>
            <template v-if="joinedDate">
              <span class="hidden h-3 w-px bg-slate-200 dark:bg-slate-700 sm:inline-block" />
              <span class="inline-flex items-center gap-1">
                <UIcon name="i-lucide-calendar" class="size-3" />
                {{ t('userHome.joinedAt', { date: joinedDate }) }}
              </span>
            </template>
          </div>

          <p
            :class="[
              'mt-2 line-clamp-2 text-sm',
              profile.bio ? 'text-slate-600 dark:text-slate-300' : 'text-slate-400'
            ]"
          >
            {{ profile.bio || t(emptyBioKey) }}
          </p>
        </div>

        <div v-if="$slots['aside-actions']" class="sm:self-end">
          <slot name="aside-actions" />
        </div>
      </div>
    </section>
  </article>
</template>
