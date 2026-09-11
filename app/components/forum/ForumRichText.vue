<script setup lang="ts">
/**
 * 论坛正文渲染：把后端输出的隐藏块占位 <div data-hide-locked="type"></div>
 * 拆成独立段落用模板渲染（锁定卡不经过 v-html），其余 HTML 片段仍走
 * ArticleRichText 的统一白名单渲染边界。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import ArticleRichText from '../content/detail/ArticleRichText.vue'

const props = defineProps<{
  html: string | null | undefined
  variant?: 'default' | 'reading'
}>()

const { t } = useI18n()

const LOCKED_PATTERN = /<div data-hide-locked="(\w+)"><\/div>/g

type Segment = { type: 'html', html: string } | { type: 'locked', hideType: string }

const segments = computed<Segment[]>(() => {
  const source = props.html ?? ''
  if (!source.includes('data-hide-locked')) {
    return [{ type: 'html', html: source }]
  }
  const result: Segment[] = []
  let lastIndex = 0
  for (const match of source.matchAll(LOCKED_PATTERN)) {
    if (match.index! > lastIndex) {
      result.push({ type: 'html', html: source.slice(lastIndex, match.index) })
    }
    result.push({ type: 'locked', hideType: match[1]! })
    lastIndex = match.index! + match[0].length
  }
  if (lastIndex < source.length) {
    result.push({ type: 'html', html: source.slice(lastIndex) })
  }
  return result
})

const LOCK_LABEL_KEYS: Record<string, string> = {
  signin: 'forum.topic.gate.hiddenSignin',
  reply: 'forum.topic.gate.hiddenReply',
  vip: 'forum.topic.gate.hiddenVip',
  pay: 'forum.topic.gate.hiddenPay'
}
</script>

<template>
  <div data-testid="forum-rich-text">
    <template v-for="(segment, index) in segments" :key="index">
      <ArticleRichText v-if="segment.type === 'html'" :html="segment.html" :variant="variant" />
      <div
        v-else
        data-testid="forum-hidden-block"
        class="my-4 flex items-center gap-2.5 rounded-xl border border-dashed border-amber-300 bg-amber-50/60 px-4 py-3 text-sm text-amber-700 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-300"
      >
        <UIcon name="i-lucide-lock" class="size-4 shrink-0" />
        {{ t(LOCK_LABEL_KEYS[segment.hideType] ?? 'forum.topic.gate.hiddenSignin') }}
      </div>
    </template>
  </div>
</template>
