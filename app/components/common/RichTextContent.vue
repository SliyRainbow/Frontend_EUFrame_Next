<script setup lang="ts">
/** 正文和评论共用的 HTML 显示边界。纯文本模式使用 Vue 文本插值。 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import { sanitizeRichText } from '../../features/content/presentation/rich-text-sanitizer'
import EmptyState from '../ui/EmptyState.vue'

const props = withDefaults(defineProps<{
  /** 后端返回的文章 HTML；null/undefined/空串都视为无正文。 */
  html: string | null | undefined
  /** 强制纯文本模式——给 SEO meta、列表预览这种不允许富文本的场景用。 */
  plain?: boolean
  /** Reading mode adds long-form typography without creating another HTML boundary. */
  variant?: 'default' | 'reading' | 'comment'
}>(), {
  plain: false,
  variant: 'default'
})

const { t } = useI18n()
const safeHtml = computed(() => sanitizeRichText(props.html, {
  asPlainText: props.plain,
  renderSmilies: props.variant === 'comment',
  hiddenLabels: Object.fromEntries(['signin', 'reply', 'pass', 'restricted'].map(rule => [rule, t(`creator.editor.richText.locked.${rule}`)]))
}))
const isEmpty = computed(() => !safeHtml.value.trim())

function toggleSpoiler(event: MouseEvent | KeyboardEvent) {
  if (event instanceof KeyboardEvent && !['Enter', ' '].includes(event.key)) return
  const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-spoiler]') : null
  if (!target || !(event.currentTarget instanceof Element) || !event.currentTarget.contains(target)) return
  if (target.hasAttribute('data-revealed') && event.target instanceof Element && event.target.closest('a')) return
  // Interactive children must not navigate while the spoiler is concealed.
  event.preventDefault()
  const revealed = target.getAttribute('aria-expanded') !== 'true'
  target.setAttribute('aria-expanded', String(revealed))
  target.toggleAttribute('data-revealed', revealed)
}
</script>

<template>
  <!-- eslint-disable vue/no-v-html -- safeHtml is produced by the shared rich-text allow-list. -->
  <div v-if="isEmpty" data-testid="article-rich-text-empty">
    <EmptyState v-if="$slots.empty" compact icon="i-lucide-file-text"><slot name="empty" /></EmptyState>
  </div>
  <p v-else-if="plain" data-testid="article-rich-text-plain" class="whitespace-pre-line">{{ safeHtml }}</p>
  <div
    v-else
    data-testid="article-rich-text"
    :class="variant === 'comment' ? 'comment-rich' : ['article-rich-text leading-relaxed', { 'article-rich-text--reading': variant === 'reading' }]"
    @click="toggleSpoiler"
    @keydown="toggleSpoiler"
    v-html="safeHtml"
  />
  <!-- eslint-enable vue/no-v-html -->
</template>

<style scoped>
/* 清洗后语义标签的统一正文排版。 */
/* Long URLs and unbroken text must fit the reading column. */
.article-rich-text {
  overflow-wrap: anywhere;
  line-height: 1.8;
}
.article-rich-text :deep(p) { margin-block: 0 1em; }
.article-rich-text :deep(h1), .article-rich-text :deep(h2), .article-rich-text :deep(h3),
.article-rich-text :deep(h4), .article-rich-text :deep(h5), .article-rich-text :deep(h6) {
  margin-block: 1.5em 0.65em;
  font-weight: 650;
  line-height: 1.4;
}
.article-rich-text :deep(h1) { font-size: 1.6em; }
.article-rich-text :deep(h2) { font-size: 1.35em; }
.article-rich-text :deep(h3) { font-size: 1.15em; }
.article-rich-text :deep(pre) { max-width: 100%; overflow-x: auto; padding: 1em; background: var(--md-sys-color-surface-container-low); border-radius: 8px; }
.article-rich-text :deep(pre code) { padding: 0; background: none; }
.article-rich-text :deep(hr) { margin-block: 1.5em; border-color: var(--md-sys-color-outline-variant); }
.article-rich-text :deep(details [data-details-body] > :last-child) { margin-bottom: 0; }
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
.article-rich-text :deep(blockquote:not([data-tone])) {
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
.article-rich-text--reading :deep(blockquote:not([data-tone])) {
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
/* 富文本与纯文本评论使用相同的行内表情尺寸，附件图片独立限宽。 */
.comment-rich { overflow-wrap: anywhere; }
.comment-rich :deep(p) { margin: 0.25rem 0; }
.comment-rich :deep(img) {
  max-width: min(100%, 20rem);
  border-radius: 0.5rem;
  margin: 0.375rem 0;
}
.comment-rich :deep(img[data-smiley]) {
  display: inline-block;
  width: auto;
  height: 1.75rem;
  max-width: 100%;
  margin: -0.25rem 0;
  border-radius: 0;
  vertical-align: text-bottom;
}
.comment-rich :deep(img[data-smiley="经典"]) { height: 1.5rem; margin-block: -0.125rem; }
.comment-rich :deep(pre) { max-width: 100%; overflow-x: auto; }
.comment-rich :deep(a) { color: rgb(37 99 235); text-decoration: underline; }
.comment-rich :deep(a.rich-text-mention) {
  padding: 0.05em 0.4em;
  border-radius: 9999px;
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
  text-decoration: none;
  font-weight: 500;
}
.comment-rich :deep(a.rich-text-mention:hover) { filter: brightness(0.96); }
</style>
