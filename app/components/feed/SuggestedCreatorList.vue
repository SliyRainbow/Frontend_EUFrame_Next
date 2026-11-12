<script setup lang="ts">
/**
 * 推荐关注：关注流还空着时出现在正文里，平时收在右侧栏。
 *
 * 一个刚注册的人点开关注页只看到「这里空空如也」就没有下一步了，所以空态本身要能行动：
 * 列出几位近期活跃的创作者，就地关注，关注完立刻把动态取回来。
 *
 * 关注按钮的结果只做一件事——把这张卡从列表里移除。不做「已关注」的切换态：
 * 这里是入口不是关系管理页，想取关去对方主页，留个假的切换开关只会让人以为能在这儿管理。
 *
 * 关注走幂等的 PUT 而不是翻转接口：列表是几秒前取的，这人要是已经在别处关注过，
 * 翻转会把「关注」变成取关。在途状态逐张卡记，所以可以连着关注好几位。
 */
import { ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { safeImageUrl } from '../../composables/ui/useSafeUrl'
import { formatCount } from '../../features/content/presentation/content-feed-mappers'
import { setFollowing } from '../../features/user/api/follow'
import type { SuggestedCreator } from '../../features/feed/model/following-timeline'

withDefaults(defineProps<{
  creators: SuggestedCreator[]
  pending?: boolean
  /** 侧栏里用单列紧凑排法；正文空态里用网格 */
  dense?: boolean
}>(), { pending: false, dense: false })

/** 已经关注了这位创作者，上层据此把卡片移出推荐并重新取动态。 */
const emit = defineEmits<{ followed: [id: string] }>()

const { t } = useI18n()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
/** 逐张卡记在途状态：一次点击只该让被点的那张按钮转圈 */
const following = ref<string[]>([])

async function follow(creator: SuggestedCreator) {
  if (following.value.includes(creator.id)) return
  following.value = [...following.value, creator.id]
  try {
    await setFollowing(creator.id, true, { apiBase })
    emit('followed', creator.id)
  } catch {
    // 失败提示由全局 http 钩子负责；这里只把按钮放开让人能再试
  } finally {
    following.value = following.value.filter(id => id !== creator.id)
  }
}
</script>

<template>
  <section
    data-testid="suggested-creators"
    class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)]"
    :class="dense ? 'p-4' : 'p-5'"
  >
    <header class="flex items-baseline gap-2">
      <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">{{ t('feed.following.suggest.title') }}</h2>
      <p class="text-xs text-slate-500 dark:text-slate-400">{{ t('feed.following.suggest.subtitle') }}</p>
    </header>

    <div
      v-if="pending && !creators.length"
      data-testid="suggested-creators-skeleton"
      class="mt-4 grid gap-3"
      :class="dense ? '' : 'sm:grid-cols-2'"
    >
      <div v-for="index in 3" :key="index" class="h-[4.25rem] animate-pulse rounded-2xl bg-[var(--ef-content-card-media)]" />
    </div>

    <ul v-else-if="creators.length" class="mt-3 grid gap-2" :class="dense ? '' : 'sm:grid-cols-2'">
      <li
        v-for="creator in creators"
        :key="creator.id"
        data-testid="suggested-creator"
        class="flex min-w-0 items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-[var(--md-sys-color-surface-container)]"
      >
        <NuxtLink :to="`/user/${encodeURIComponent(creator.id)}`" class="shrink-0" :aria-label="creator.displayName">
          <img
            v-if="safeImageUrl(creator.avatarUrl)"
            :src="safeImageUrl(creator.avatarUrl)!"
            :alt="creator.displayName"
            class="size-10 rounded-full object-cover"
            loading="lazy"
          >
          <span v-else class="grid size-10 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
            <UIcon name="i-lucide-user" class="size-5" />
          </span>
        </NuxtLink>
        <div class="min-w-0 flex-1">
          <NuxtLink
            :to="`/user/${encodeURIComponent(creator.id)}`"
            class="block truncate text-sm font-semibold text-slate-900 hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-400"
          >{{ creator.displayName }}</NuxtLink>
          <p class="truncate text-xs text-slate-500 dark:text-slate-400">
            {{ t('feed.following.suggest.creatorStats', { works: formatCount(creator.works), likes: formatCount(creator.likes) }) }}
          </p>
        </div>
        <!-- 侧栏窄：紧凑排法省掉加号，把宽度让给作品数与获赞数；在途时转圈顶替文字，min-w 保持按钮不变宽 -->
        <button
          type="button"
          data-testid="suggested-creator-follow"
          class="inline-flex h-8 min-w-12 shrink-0 items-center justify-center gap-1 rounded-full bg-[var(--md-sys-color-primary)] px-3 text-xs font-semibold text-[var(--md-sys-color-on-primary)] transition-opacity hover:opacity-90 disabled:opacity-60"
          :disabled="following.includes(creator.id)"
          :aria-label="t('feed.following.suggest.followAria', { name: creator.displayName })"
          @click="follow(creator)"
        >
          <UIcon v-if="following.includes(creator.id)" name="i-lucide-loader-2" class="size-3.5 animate-spin" />
          <UIcon v-else-if="!dense" name="i-lucide-plus" class="size-3.5" />
          <span v-if="!dense || !following.includes(creator.id)">{{ t('feed.following.suggest.follow') }}</span>
        </button>
      </li>
    </ul>

    <p v-else data-testid="suggested-creators-empty" class="mt-3 text-sm text-slate-500 dark:text-slate-400">
      {{ t('feed.following.suggest.none') }}
    </p>
  </section>
</template>
