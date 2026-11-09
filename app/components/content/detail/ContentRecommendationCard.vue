<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { safeImageUrl, safeInternalRoute } from '../../../composables/ui/useSafeUrl'
import { resolveArticleDetailRoute } from '../../../features/content/presentation/article-detail-route'
import type { ContentRecommendationItem } from '../../../types/content'

const props = withDefaults(defineProps<{
  item: ContentRecommendationItem
  layout?: 'stack' | 'horizontal'
}>(), { layout: 'stack' })

const imageFailed = ref(false)
const avatarFailed = ref(false)
const href = computed(() => {
  const route = resolveArticleDetailRoute(props.item.type, props.item.id)
  return route ? safeInternalRoute(route) : null
})
const imageUrl = computed(() => imageFailed.value ? '' : safeImageUrl(props.item.coverUrl))
watch(() => props.item.coverUrl, () => { imageFailed.value = false })
const avatarUrl = computed(() => avatarFailed.value ? '' : safeImageUrl(props.item.avatarUrl))
watch(() => props.item.avatarUrl, () => { avatarFailed.value = false })
const showViews = computed(() => props.item.type === 'VIDEO' && Boolean(props.item.views))
</script>

<template>
  <article
    data-testid="content-recommendation-card"
    :data-content-type="item.type"
    class="relative flex gap-3 rounded-[var(--md-sys-shape-extra-large)]"
    :class="layout === 'horizontal' ? 'w-[17rem] shrink-0 sm:w-[20rem]' : ''"
  >
    <!--
      整卡可点做成一张盖住整块区域的链接，而不是
      `<component :is="href ? 'NuxtLink' : 'article'">`：本应用没有全局注册组件，
      那种字符串写法解析不到，会静默渲染成没有 href 的 <NuxtLink> 元素——
      这张卡以前就是这样整张点不动的。写成真标签才有真 <a>，
      覆盖式又省掉把卡片内容复制一遍（内容比统计卡那种两个 span 多得多）。
    -->
    <NuxtLink
      v-if="href"
      :to="href"
      data-testid="recommendation-link"
      class="absolute inset-0 z-10 rounded-[var(--md-sys-shape-extra-large)] focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]"
      :aria-label="item.title"
    />
    <div
      data-testid="recommendation-cover"
      class="relative aspect-video w-24 shrink-0 self-start overflow-hidden rounded-lg bg-slate-100 sm:w-28 dark:bg-slate-800"
    >
      <img v-if="imageUrl" data-testid="recommendation-cover-image" class="h-full w-full object-cover" :src="imageUrl" :alt="item.title" loading="lazy" @error="imageFailed = true">
      <div v-else data-testid="recommendation-cover-fallback" class="grid h-full place-items-center text-slate-400 dark:text-slate-500">
        <UIcon :name="item.type === 'MUSIC' ? 'i-lucide-music' : 'i-lucide-image-off'" class="size-5" />
      </div>
      <span v-if="item.duration" class="absolute bottom-1 right-1 rounded bg-black/70 px-1.5 text-xs text-white">{{ item.duration }}</span>
    </div>
    <div class="min-w-0 flex-1">
      <h3 class="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">{{ item.title }}</h3>
      <div data-testid="recommendation-meta" class="mt-1.5 flex min-w-0 items-center gap-1.5 text-xs text-slate-400">
        <div data-testid="recommendation-author" class="recommendation-author flex min-w-0 flex-1 items-center gap-1.5" :title="item.author">
          <img v-if="avatarUrl" data-testid="recommendation-avatar" class="size-5 shrink-0 rounded-full object-cover" :src="avatarUrl" :alt="item.author" loading="lazy" @error="avatarFailed = true">
          <span v-else data-testid="recommendation-avatar-fallback" class="grid size-5 shrink-0 place-items-center rounded-full bg-slate-100 dark:bg-slate-800" role="img" :aria-label="item.author">
            <UIcon name="i-lucide-user" class="size-3" aria-hidden="true" />
          </span>
          <span data-testid="recommendation-author-name" class="min-w-0 truncate" :class="{ 'recommendation-author__optional-name': showViews }">{{ item.author }}</span>
        </div>
        <span v-if="showViews" data-testid="recommendation-views" class="ml-auto inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
          <UIcon name="i-lucide-eye" class="size-3 shrink-0" aria-hidden="true" />
          <span class="tabular-nums">{{ item.views }}</span>
        </span>
      </div>
    </div>
  </article>
</template>

<style scoped>
.recommendation-author {
  container: recommendation-author / inline-size;
}

.recommendation-author__optional-name {
  display: none;
}

@container recommendation-author (min-width: 7rem) {
  .recommendation-author__optional-name { display: block; }
}
</style>
