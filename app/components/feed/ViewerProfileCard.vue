<script setup lang="ts">
/**
 * 关注流三栏版式左栏顶部的「我」：头像、昵称、等级，和关注 / 粉丝 / 作品三个数。
 *
 * 等级与计数来自当前用户的完整资料（useCurrentUserProfile，侧栏用户菜单也用它，启动时就已取好），
 * 这里的 load() 在已取到时直接返回、不再发请求；完整资料到之前先用登录态里的昵称与头像顶上。
 */
import { computed, onMounted } from 'vue'
import { useI18n } from '#imports'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { safeImageUrl } from '../../utils/safeUrl'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import { formatCount } from '../../features/content/presentation/feedMappers'
import LevelBadge from '../shared/LevelBadge.vue'

const { t, locale } = useI18n()
const { currentUser } = useAuthSession()
const { profile, load } = useCurrentUserProfile()

onMounted(() => { void load().catch(() => undefined) })

const viewer = computed(() => {
  const user = currentUser.value
  if (!user) return null
  // 资料属于别的账号（切换账号的瞬间）时不用，免得串号
  const full = profile.value?.id === user.id ? profile.value : null
  return {
    href: `/user/${encodeURIComponent(user.id)}`,
    name: full?.nickname || user.nickname,
    avatar: safeImageUrl(full?.avatar ?? user.avatarUrl),
    level: full?.level ?? null,
    stats: [
      { key: 'following', value: full?.followingCount },
      { key: 'followers', value: full?.followerCount },
      { key: 'works', value: full?.contentCount }
    ] as const
  }
})
</script>

<template>
  <section
    v-if="viewer"
    data-testid="viewer-profile-card"
    class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] p-4"
  >
    <NuxtLink :to="viewer.href" class="group flex min-w-0 items-center gap-3">
      <img v-if="viewer.avatar" loading="lazy" decoding="async" :src="viewer.avatar" alt="" class="size-12 shrink-0 rounded-full object-cover">
      <span v-else class="grid size-12 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
        <UIcon name="i-lucide-user" class="size-6" />
      </span>
      <span class="min-w-0">
        <span
          data-testid="viewer-profile-name"
          class="block truncate text-[0.9375rem] font-bold text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
        >{{ viewer.name }}</span>
        <LevelBadge v-if="viewer.level !== null" :level="viewer.level" class="mt-1" />
      </span>
    </NuxtLink>
    <dl class="mt-4 grid grid-cols-3 text-center">
      <!-- 数字在上、名称在下；DOM 里仍是先名称后数值，读屏按「关注 12」念 -->
      <div v-for="stat in viewer.stats" :key="stat.key" :data-testid="`viewer-profile-${stat.key}`" class="flex flex-col-reverse">
        <dt class="text-xs text-slate-500 dark:text-slate-400">
          {{ t(`feed.following.viewer.${stat.key}`) }}
        </dt>
        <dd class="mt-0.5 text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
          {{ stat.value === undefined ? '–' : formatCount(stat.value, locale) }}
        </dd>
      </div>
    </dl>
  </section>
</template>
