<script setup lang="ts">
/** 搜索、关注和粉丝列表共用的用户卡片。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import LevelBadge from '../shared/LevelBadge.vue'
import { safeImageUrl } from '../../composables/ui/useSafeUrl'
import type { UserCardData } from '../../features/user/model/user-card'

const props = defineProps<{ data: UserCardData }>()
const { t } = useI18n()

const displayName = computed(() => {
  const nick = props.data.nickname?.trim()
  if (nick) return nick
  const username = props.data.username?.trim()
  if (username) return username
  return t('user.fallbackName', { id: props.data.id })
})

const avatarUrl = computed(() => safeImageUrl(props.data.avatar))
const avatarFailed = ref(false)
watch(avatarUrl, () => { avatarFailed.value = false })
const hasAvatarImage = computed(() => Boolean(avatarUrl.value && !avatarFailed.value))
</script>

<template>
  <NuxtLink
    :to="`/user/${encodeURIComponent(data.id)}`"
    data-testid="user-card"
    class="group flex h-full min-w-0 items-center gap-3 rounded-[var(--md-sys-shape-extra-large)] border border-slate-200 bg-white p-3 outline-none transition-colors duration-200 hover:border-blue-200 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-800 dark:focus-visible:ring-offset-slate-950"
  >
    <div data-testid="user-card-avatar" class="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
      <img
        v-if="hasAvatarImage"
        decoding="async"
        :src="avatarUrl"
        :alt="displayName"
        class="size-full object-cover"
        width="48"
        height="48"
        loading="lazy"
        @error="avatarFailed = true"
      >
      <UIcon v-else data-testid="user-card-avatar-fallback" name="i-lucide-user" class="size-6" />
    </div>
    <div class="min-w-0 flex-1">
      <div class="flex items-center gap-2">
        <h3 data-testid="user-card-nickname" :title="displayName" class="truncate text-sm font-semibold text-slate-900 transition-colors group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-300">
          {{ displayName }}
        </h3>
        <span
          v-if="data.level != null"
          data-testid="user-card-level"
          class="shrink-0"
        >
          <LevelBadge :level="data.level" size="sm" />
        </span>
      </div>
      <p
        data-testid="user-card-bio"
        class="mt-1 line-clamp-2 break-words text-xs text-slate-500 dark:text-slate-400"
      >
        {{ data.bio?.trim() || t('user.emptyBio') }}
      </p>
    </div>
    <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-500 dark:text-slate-600" />
  </NuxtLink>
</template>
