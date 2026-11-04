<script setup lang="ts">
/**
 * 文学书卡。外观与交互对齐 [VideoCard](./VideoCard.vue)（卡片家族基准，规范写在那里）。
 *
 * 文学分区专属的是版式：横版书卡——左侧 3:4 书封，右侧标题 / 简介 / 字数与时长 / 作者。
 * 书封是竖的，放到卡片顶部会把卡片拉得过高，所以这一种不走"媒介在上"。
 *
 * 书封内缩 12px（p-3），与主题里 literature-book-card 的 --md3-card-inset 一致，
 * 书封圆角 = 卡片圆角 − 12px，内外两层圆角才是同心的。
 */
import { computed, ref, watch } from 'vue'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { LiteratureBookData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'

const props = withDefaults(defineProps<{ data: LiteratureBookData; rank?: number }>(), { rank: 0 })

const coverFailed = ref(false)
const avatarFailed = ref(false)
watch(() => props.data.coverUrl, () => { coverFailed.value = false })
watch(() => props.data.avatarUrl, () => { avatarFailed.value = false })

const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const hasCover = computed(() => Boolean(coverUrl.value && !coverFailed.value))
const avatarUrl = computed(() => safeImageUrl(props.data.avatarUrl))
const hasAvatar = computed(() => Boolean(avatarUrl.value && !avatarFailed.value))

const visibleTags = computed(() => props.data.tags.slice(0, 3))
const hasChips = computed(() => Boolean(props.data.words) || props.data.readingMinutes > 0 || visibleTags.value.length > 0)
const detailHref = computed(() => `/literature/${encodeURIComponent(props.data.id)}`)
</script>

<template>
  <NuxtLink
    data-testid="literature-book-card"
    :to="detailHref"
    :aria-label="data.title"
    class="group flex min-w-0 gap-3 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
  >
    <!--
      self-start：flex 子项默认 align-self: stretch，文字列一高，书封就被纵向拉长、
      3:4 变成细长条（以前在等高网格里就是这样）。固定在顶部才守得住开本比例。
    -->
    <div
      data-testid="literature-book-card-cover"
      class="relative aspect-[3/4] w-22 shrink-0 self-start overflow-hidden bg-[var(--ef-content-card-media)] ring-1 ring-slate-100 sm:w-26 dark:ring-slate-800"
    >
      <img
        v-if="hasCover"
        class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
        :src="coverUrl"
        :alt="data.title"
        loading="lazy"
        @error="coverFailed = true"
      >
      <ContentCoverPlaceholder v-else kind="literature" :title="data.title" />
      <span
        v-if="rank"
        data-testid="literature-book-card-rank"
        class="absolute left-1.5 top-1.5 rounded-[20px] bg-[var(--md-sys-color-surface-container-lowest)] px-2 py-1 text-[11px] font-black tabular-nums text-[var(--md-sys-color-on-surface)] backdrop-blur"
      >{{ String(rank).padStart(2, '0') }}</span>
    </div>

    <div class="flex min-w-0 flex-1 flex-col gap-2">
      <h3
        data-testid="literature-book-card-title"
        class="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400"
      >{{ data.title }}</h3>

      <p
        v-if="data.summary"
        data-testid="literature-book-card-summary"
        class="line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400"
      >{{ data.summary }}</p>

      <!-- 文学专属：字数 / 估读时长 / 标签，与游戏卡标签同一种中性小胶囊 -->
      <div v-if="hasChips" data-testid="literature-book-card-tags" class="flex flex-wrap gap-1.5">
        <span
          v-if="data.words"
          class="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500 dark:bg-slate-800 dark:text-slate-400"
        >
          <UIcon name="i-lucide-file-text" class="size-3" />
          <span class="tabular-nums">{{ data.words }}</span>
        </span>
        <span
          v-if="data.readingMinutes > 0"
          class="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500 dark:bg-slate-800 dark:text-slate-400"
        >
          <UIcon name="i-lucide-clock-3" class="size-3" />
          <span class="tabular-nums">约 {{ data.readingMinutes }} 分钟</span>
        </span>
        <span
          v-for="tag in visibleTags"
          :key="tag"
          class="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500 dark:bg-slate-800 dark:text-slate-400"
        >{{ tag }}</span>
      </div>

      <div
        data-testid="literature-book-card-meta"
        class="mt-auto flex min-w-0 items-center gap-1.5 border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400"
      >
        <img
          v-if="hasAvatar"
          data-testid="literature-book-card-avatar"
          class="size-5 shrink-0 rounded-full object-cover"
          :src="avatarUrl"
          :alt="data.author"
          loading="lazy"
          @error="avatarFailed = true"
        >
        <span
          v-else
          data-testid="literature-book-card-avatar-fallback"
          class="grid size-5 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
        >
          <UIcon name="i-lucide-user" class="size-3" />
        </span>
        <span class="min-w-0 truncate">{{ data.author }}</span>
        <span class="ml-auto inline-flex shrink-0 items-center gap-2 text-slate-400 dark:text-slate-500">
          <span class="inline-flex items-center gap-1">
            <UIcon name="i-lucide-eye" class="size-3" />
            <span class="tabular-nums">{{ data.views }}</span>
          </span>
          <span class="inline-flex items-center gap-1">
            <UIcon name="i-lucide-heart" class="size-3" />
            <span class="tabular-nums">{{ data.likes }}</span>
          </span>
        </span>
      </div>
    </div>
  </NuxtLink>
</template>
