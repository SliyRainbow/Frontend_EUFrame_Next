<script setup lang="ts">
/**
 * 关注流侧栏里的「我的关注」：既是名单，也是作者筛选——点一个人就只看 TA 的动态（B 站动态页的做法）。
 * 想去对方主页，点动态卡片上的昵称，或选中后顶部的「进入主页」。
 *
 * 名单按关注时间倒序分页取（一次一页，按需加载更多）；比可视区高时由所在的侧栏整体滚动，
 * 这里不再套一层滚动区——嵌套滚动时滚轮落在名单上就推不动侧栏。
 * 关注关系在别处变了（revision 加一）就从第一页重取。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { safeImageUrl } from '../../utils/safeUrl'
import type { FollowingAuthor } from '../../features/discovery/model/followingTimeline'
import { fetchFollowing } from '../../features/user/api/follow'
import type { UserProfileVO } from '../../features/user/api/profile'

const PAGE_SIZE = 20

const props = withDefaults(defineProps<{
  /** 当前「只看 TA」的那一位；null 为全部 */
  selectedId?: string | null
  revision?: number
}>(), { selectedId: null, revision: 0 })

const emit = defineEmits<{ select: [author: FollowingAuthor | null] }>()

const { t } = useI18n()
const { currentUser } = useAuthSession()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined

const people = ref<FollowingAuthor[]>([])
const total = ref(0)
const page = ref(0)
const loaded = ref(false)
/** 第一页就没取到：骨架不能一直挂着，整块不显示 */
const failed = ref(false)
const loadingMore = ref(false)
let latestRequest = 0

const hasMore = computed(() => people.value.length < total.value)

function toAuthor(person: UserProfileVO): FollowingAuthor {
  return { id: person.id, name: person.nickname, avatar: safeImageUrl(person.avatar) }
}

async function load(nextPage: number) {
  const me = currentUser.value?.id
  if (!me) return
  const request = ++latestRequest
  if (nextPage > 1) loadingMore.value = true
  try {
    const result = await fetchFollowing(me, { page: nextPage, size: PAGE_SIZE }, { apiBase })
    // 等待期间又发了新请求（换了账号，或关注关系又变了）：这一份已经过时
    if (request !== latestRequest) return
    const incoming = result.content.map(toAuthor)
    const seen = new Set(nextPage > 1 ? people.value.map(person => person.id) : [])
    people.value = nextPage > 1 ? [...people.value, ...incoming.filter(person => !seen.has(person.id))] : incoming
    total.value = result.totalElements
    page.value = nextPage
    loaded.value = true
    failed.value = false
  } catch {
    // 侧栏是辅助信息，拉不到就不显示，不打扰主流程（已有的名单保留，加载更多失败可以再点）
    if (request === latestRequest && !loaded.value) failed.value = true
  } finally {
    if (request === latestRequest) loadingMore.value = false
  }
}

// 分开的两个源逐个比较：currentUser 换成同一个人的新对象（资料刷新）时不该重取
watch([() => currentUser.value?.id, () => props.revision], () => load(1), { immediate: true })
</script>

<template>
  <section
    v-if="people.length || (!loaded && !failed)"
    data-testid="following-authors"
    class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] p-3"
  >
    <header class="flex items-baseline justify-between gap-2 px-1.5 pt-1">
      <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">
        {{ t('feed.following.authors.title') }}
      </h2>
      <p v-if="total" class="text-xs text-slate-500 dark:text-slate-400">
        {{ t('feed.following.authors.count', { count: total }) }}
      </p>
    </header>

    <div v-if="!loaded" data-testid="following-authors-skeleton" class="mt-2 space-y-1">
      <div v-for="index in 5" :key="index" class="h-10 animate-pulse rounded-xl bg-[var(--ef-content-card-media)]" />
    </div>

    <ul v-else class="mt-2 space-y-0.5">
      <li>
        <button
          type="button"
          data-testid="following-author-all"
          class="flex w-full items-center gap-2.5 rounded-xl px-1.5 py-1.5 text-left text-sm transition-colors"
          :class="selectedId === null
            ? 'bg-[var(--md-sys-color-secondary-container)] font-semibold text-[var(--md-sys-color-on-secondary-container)]'
            : 'text-slate-700 hover:bg-[var(--md-sys-color-surface-container)] dark:text-slate-300'"
          :aria-pressed="selectedId === null"
          @click="emit('select', null)"
        >
          <span class="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--md-sys-color-surface-container-high)]">
            <UIcon name="i-lucide-users" class="size-4" />
          </span>
          {{ t('feed.following.authors.all') }}
        </button>
      </li>
      <li v-for="person in people" :key="person.id">
        <button
          type="button"
          data-testid="following-author"
          :data-author-id="person.id"
          class="flex w-full min-w-0 items-center gap-2.5 rounded-xl px-1.5 py-1.5 text-left text-sm transition-colors"
          :class="selectedId === person.id
            ? 'bg-[var(--md-sys-color-secondary-container)] font-semibold text-[var(--md-sys-color-on-secondary-container)]'
            : 'text-slate-700 hover:bg-[var(--md-sys-color-surface-container)] dark:text-slate-300'"
          :aria-pressed="selectedId === person.id"
          :aria-label="t('feed.following.authors.only', { name: person.name })"
          @click="emit('select', person)"
        >
          <img
            v-if="person.avatar"
            decoding="async"
            :src="person.avatar"
            alt=""
            class="size-8 shrink-0 rounded-full object-cover"
            loading="lazy"
          >
          <span v-else class="grid size-8 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
            <UIcon name="i-lucide-user" class="size-4" />
          </span>
          <span class="min-w-0 truncate">{{ person.name }}</span>
        </button>
      </li>
      <li v-if="hasMore">
        <button
          type="button"
          data-testid="following-authors-more"
          class="mt-1 w-full rounded-xl py-1.5 text-xs font-semibold text-blue-600 transition-colors hover:bg-[var(--md-sys-color-surface-container)] disabled:opacity-60 dark:text-blue-300"
          :disabled="loadingMore"
          @click="load(page + 1)"
        >
          {{ t('feed.following.authors.loadMore') }}
        </button>
      </li>
    </ul>
  </section>
</template>
