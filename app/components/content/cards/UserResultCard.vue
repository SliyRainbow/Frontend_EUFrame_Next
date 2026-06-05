<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import LevelBadge from '../../shared/LevelBadge.vue'
import type { SearchUser } from '../../../services/search/search'

const props = defineProps<{ data: SearchUser }>()
const { t } = useI18n()

const displayName = computed(() => {
  const nick = props.data.nickname?.trim()
  if (nick) return nick
  const username = props.data.username?.trim()
  if (username) return username
  return t('user.fallbackName', { id: props.data.id })
})

const avatarStyle = computed(() => {
  const seed = (props.data.id || 0) * 47
  const hue = ((seed % 360) + 360) % 360
  return `background-image: linear-gradient(135deg, hsl(${hue} 60% 70%), hsl(${(hue + 30) % 360} 60% 85%));`
})

const initial = computed(() => {
  const source = displayName.value
  return source.length > 0 ? source.charAt(0).toUpperCase() : '?'
})

const hasAvatarImage = computed(() => Boolean(props.data.avatar?.trim()))
</script>

<template>
  <article
    data-testid="user-result-card"
    class="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900"
  >
    <div data-testid="user-result-avatar" class="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full text-white" :style="avatarStyle">
      <img
        v-if="hasAvatarImage"
        :src="data.avatar!"
        :alt="displayName"
        class="size-full object-cover"
        loading="lazy"
      >
      <span v-else class="text-base font-bold">{{ initial }}</span>
    </div>
    <div class="min-w-0 flex-1">
      <div class="flex items-center gap-2">
        <h3 data-testid="user-result-nickname" class="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
          {{ displayName }}
        </h3>
        <span
          v-if="data.level != null"
          data-testid="user-result-level"
          class="shrink-0"
        >
          <LevelBadge :level="data.level" size="sm" />
        </span>
      </div>
      <p
        data-testid="user-result-bio"
        class="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400"
      >
        {{ data.bio?.trim() || t('user.emptyBio') }}
      </p>
    </div>
  </article>
</template>
