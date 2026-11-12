<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'

/**
 * 子分类页头（横幅式）：品牌紫渐变 + 装饰光斑的圆角容器，把面包屑/大标题/描述收进
 * 一个视觉区块，避免「多行散字直线堆叠」的大纲感。
 * 纯展示组件，文案由页面解析后传入；分类切换由侧栏与 ContentFeedHeader 负责。
 * name 缺省（无效/已下线的分类）时退化为纯面包屑（无横幅容器），标题/描述/装饰隐去。
 */
const props = defineProps<{
  backTo: string
  backLabel: string
  name?: string
  description?: string | null
}>()

const { t } = useI18n()

const banner = computed(() => Boolean(props.name))
</script>

<template>
  <header
    data-testid="content-category-header"
    class="mb-6"
    :class="banner
      ? 'relative overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-gradient-to-r from-violet-500/10 via-fuchsia-400/5 to-transparent px-5 py-5 sm:px-7 dark:from-violet-400/15 dark:via-fuchsia-300/5'
      : ''"
  >
    <!-- 装饰光斑：打破纯色块的单调，纯装饰不进可访问性树 -->
    <template v-if="banner">
      <div aria-hidden="true" class="pointer-events-none absolute -right-8 -top-16 size-44 rounded-full bg-violet-400/20 blur-3xl dark:bg-violet-300/10" />
      <div aria-hidden="true" class="pointer-events-none absolute -bottom-16 right-20 size-36 rounded-full bg-fuchsia-400/15 blur-3xl dark:bg-fuchsia-300/10" />
    </template>

    <nav
      :aria-label="t('taxonomy.breadcrumbLabel')"
      class="relative flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400"
    >
      <NuxtLink
        :to="backTo"
        data-testid="content-category-back"
        class="text-[var(--md-sys-color-primary)] transition-colors hover:underline"
      >
        {{ backLabel }}
      </NuxtLink>
      <template v-if="name">
        <UIcon name="i-lucide-chevron-right" class="size-3 shrink-0 opacity-70" />
        <span aria-current="page" class="truncate">{{ name }}</span>
      </template>
    </nav>

    <template v-if="name">
      <h1 data-testid="content-category-title" class="relative mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
        {{ name }}
      </h1>
      <p
        v-if="description"
        data-testid="content-category-description"
        class="relative mt-1.5 max-w-2xl text-sm text-slate-500"
      >
        {{ description }}
      </p>
    </template>
  </header>
</template>
