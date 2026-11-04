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
  /** Reading mode adds long-form typography without creating another HTML boundary. */
  variant?: 'default' | 'reading'
}>(), {
  plain: false,
  variant: 'default'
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
    :class="['article-rich-text leading-relaxed', variant === 'reading' ? 'article-rich-text--reading' : '']"
    v-html="safeHtml"
  />
</template>

<style scoped>
/* 清洗后语义标签的统一正文排版。 */
/* 长网址、长英文串放不下时断开：老站正文里常贴整条链接，手机上会把正文撑出屏幕 */
.article-rich-text {
  overflow-wrap: break-word;
}
/* 正文放在带内边距的区块里：开头的标题、段落不再叠一层上外边距 */
.article-rich-text > :deep(:first-child) {
  margin-top: 0;
}
.article-rich-text :deep(a) {
  color: var(--md-sys-color-primary);
  text-decoration: underline;
  text-underline-offset: 2px;
}
.article-rich-text :deep(a:hover) {
  color: var(--md-sys-color-primary);
}
/* @ 提及：做成不带下划线的胶囊，和正文里的普通外链区分开 */
.article-rich-text :deep(a.rich-text-mention) {
  padding: 0.05em 0.4em;
  border-radius: 9999px;
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
  text-decoration: none;
  font-weight: 500;
}
.article-rich-text :deep(a.rich-text-mention:hover) {
  filter: brightness(0.96);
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
  color: var(--md-sys-color-on-surface-variant);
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
  background: var(--md-sys-color-surface-container-low);
  border-radius: 0.25rem;
  font-size: 0.9em;
}
.article-rich-text--reading {
  color: var(--md-sys-color-on-surface);
  font-size: clamp(1rem, 0.96rem + 0.2vw, 1.125rem);
  line-height: 1.95;
}
.article-rich-text--reading :deep(p) {
  margin: 0 0 1.35em;
}
.article-rich-text--reading :deep(h1),
.article-rich-text--reading :deep(h2),
.article-rich-text--reading :deep(h3) {
  margin: 1.8em 0 0.75em;
  color: var(--md-sys-color-on-surface);
  font-weight: 700;
  line-height: 1.35;
}
.article-rich-text--reading :deep(h1) { font-size: 1.65em; }
.article-rich-text--reading :deep(h2) { font-size: 1.4em; }
.article-rich-text--reading :deep(h3) { font-size: 1.2em; }
.article-rich-text--reading :deep(blockquote) {
  margin: 1.5em 0;
  padding: 0.75em 1em;
  border-left: 3px solid var(--md-sys-color-primary);
  background: var(--md-sys-color-surface-container-low);
  border-radius: 0 var(--md-sys-shape-medium) var(--md-sys-shape-medium) 0;
}
.article-rich-text--reading :deep(img) {
  margin: 2rem auto;
  border-radius: var(--md-sys-shape-large);
}
</style>
