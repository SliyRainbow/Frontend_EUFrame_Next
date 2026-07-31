<script setup lang="ts">
/* eslint-disable vue/no-v-html -- centralized allow-list sanitizer is the only HTML render boundary */
/** 文章正文的唯一 HTML 渲染入口，统一执行 URL 与标签白名单清洗。 */
import { computed } from 'vue'
import { sanitizeRichText } from '../../../features/content/presentation/rich-text-sanitizer'

const props = withDefaults(defineProps<{
  /** 后端返回的文章 HTML；null/undefined/空串都视为无正文。 */
  html: string | null | undefined
  /** 强制纯文本模式——给 SEO meta、列表预览这种不允许富文本的场景用。 */
  plain?: boolean
}>(), {
  plain: false
})

const safeHtml = computed(() => sanitizeRichText(props.html, { asPlainText: props.plain }))
const isEmpty = computed(() => !safeHtml.value.trim())
</script>

<template>
  <div v-if="isEmpty" data-testid="article-rich-text-empty" class="text-slate-400 dark:text-slate-500">
    <slot name="empty" />
  </div>
  <p v-else-if="plain" data-testid="article-rich-text-plain" class="whitespace-pre-line">{{ safeHtml }}</p>
  <!--
    v-html 的输入已经经过 rich-text-sanitizer 白名单清洗；样式统一由下方语义标签选择器控制。
  -->
  <div
    v-else
    data-testid="article-rich-text"
    class="article-rich-text leading-relaxed"
    v-html="safeHtml"
  />
</template>

<style scoped>
/* 清洗后语义标签的统一正文排版。 */
.article-rich-text :deep(a) {
  color: rgb(37 99 235); /* blue-600 */
  text-decoration: underline;
  text-underline-offset: 2px;
}
.article-rich-text :deep(a:hover) {
  color: rgb(29 78 216); /* blue-700 */
}
.article-rich-text :deep(strong),
.article-rich-text :deep(b) {
  font-weight: 600;
  color: inherit;
}
.article-rich-text :deep(ul),
.article-rich-text :deep(ol) {
  margin: 0.5em 0;
  padding-left: 1.5em;
}
.article-rich-text :deep(ul) { list-style: disc; }
.article-rich-text :deep(ol) { list-style: decimal; }
.article-rich-text :deep(blockquote) {
  margin: 0.5em 0;
  padding-left: 0.75em;
  border-left: 3px solid rgb(226 232 240); /* slate-200 */
  color: rgb(100 116 139); /* slate-500 */
}
.article-rich-text :deep(img) {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 0.75rem auto;
  border-radius: 0.5rem;
}
.article-rich-text :deep(code) {
  padding: 0.1em 0.3em;
  background: rgb(241 245 249); /* slate-100 */
  border-radius: 0.25rem;
  font-size: 0.9em;
}
</style>
