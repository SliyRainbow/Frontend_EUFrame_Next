<script setup lang="ts">
/** 正文和评论共用的 HTML 显示边界。纯文本模式使用 Vue 文本插值，富文本插图委托给全局灯箱预览。 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import { useImageLightbox } from '../../composables/ui/useImageLightbox'
import { sanitizeRichText } from '../../features/content/presentation/richTextSanitizer'
import { safeImageUrl } from '../../utils/safeUrl'
import EmptyState from '../ui/EmptyState.vue'

const props = withDefaults(defineProps<{
  /** 后端返回的文章 HTML；null/undefined/空串都视为无正文。 */
  html: string | null | undefined
  /** 强制纯文本模式——给 SEO meta、列表预览这种不允许富文本的场景用。 */
  plain?: boolean
  /** Reading mode adds long-form typography without creating another HTML boundary. */
  variant?: 'default' | 'reading' | 'comment'
  /** 审核预览场景保留已解锁的权限隐藏块边界并展示门槛徽章。 */
  revealHiddenRules?: boolean
  /** 由正文所属业务提供的隐藏块访问提示词条。 */
  lockedRuleLabels?: Readonly<Record<string, string>>
}>(), {
  plain: false,
  variant: 'default',
  revealHiddenRules: false,
  lockedRuleLabels: undefined
})

const { t } = useI18n()
const { openImageLightbox } = useImageLightbox()
const safeHtml = computed(() => sanitizeRichText(props.html, {
  asPlainText: props.plain,
  renderSmilies: props.variant === 'comment',
  hiddenLabels: props.lockedRuleLabels
    ? { restricted: t('creator.editor.richText.locked.restricted'),
        ...Object.fromEntries(Object.entries(props.lockedRuleLabels).map(([rule, key]) => [rule, t(key)])) }
    : Object.fromEntries(['signin', 'reply', 'pass', 'restricted'].map(rule => [rule, t(`creator.editor.richText.locked.${rule}`)])),
  revealHiddenRules: props.revealHiddenRules,
  hiddenRuleLabels: props.revealHiddenRules
    ? props.lockedRuleLabels
      ? Object.fromEntries(Object.entries(props.lockedRuleLabels).map(([rule, key]) => [rule, t(key)]))
      : Object.fromEntries(['signin', 'reply', 'pass'].map(rule => [rule, t(`creator.editor.richText.hiddenRules.${rule}`)]))
    : undefined
}))
const isEmpty = computed(() => !safeHtml.value.trim())

function isPreviewableImage(element: HTMLImageElement, boundary: Element): boolean {
  if (element.hasAttribute('data-smiley')) return false
  const link = element.closest('a[href]')
  if (link && boundary.contains(link)) return false
  const spoiler = element.closest('[data-spoiler]')
  if (spoiler && boundary.contains(spoiler) && !spoiler.hasAttribute('data-revealed')) return false
  const details = element.closest('details')
  if (details && boundary.contains(details) && !details.open) return false
  return Boolean(safeImageUrl(element.getAttribute('src') ?? ''))
}

function toggleSpoiler(event: MouseEvent | KeyboardEvent): boolean {
  if (event instanceof KeyboardEvent && !['Enter', ' '].includes(event.key)) return false
  const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-spoiler]') : null
  if (!target || !(event.currentTarget instanceof Element) || !event.currentTarget.contains(target)) return false
  if (target.hasAttribute('data-revealed') && event.target instanceof Element && event.target.closest('a, img:not([data-smiley])')) return false
  // Interactive children must not navigate while the spoiler is concealed.
  event.preventDefault()
  const revealed = target.getAttribute('aria-expanded') !== 'true'
  target.setAttribute('aria-expanded', String(revealed))
  target.toggleAttribute('data-revealed', revealed)
  return true
}

function handleRichTextClick(event: MouseEvent) {
  if (toggleSpoiler(event)) return
  if (!(event.target instanceof HTMLImageElement) || !(event.currentTarget instanceof HTMLElement)) return
  const boundary = event.currentTarget
  if (!isPreviewableImage(event.target, boundary)) return

  const candidates = Array.from(boundary.querySelectorAll('img')).filter(img => isPreviewableImage(img, boundary))
  const activeIndex = candidates.indexOf(event.target)
  if (activeIndex < 0) return

  const fallbackTitle = event.target.getAttribute('alt')?.trim()
    || event.target.getAttribute('title')?.trim()
    || document.querySelector('main h1, article h1, h1')?.textContent?.trim()
    || t('imageViewer.preview')

  openImageLightbox({
    title: fallbackTitle,
    index: activeIndex,
    images: candidates.map((img, index) => {
      const src = img.getAttribute('src') ?? ''
      const label = img.getAttribute('alt')?.trim() || img.getAttribute('title')?.trim() || ''
      return {
        id: `rich-img-${index}-${src}`,
        src,
        alt: label || fallbackTitle,
        caption: label || undefined
      }
    })
  })
}
</script>

<template>
  <!-- eslint-disable vue/no-v-html -- safeHtml is produced by the shared rich-text allow-list. -->
  <div v-if="isEmpty" data-testid="article-rich-text-empty">
    <EmptyState v-if="$slots.empty" compact icon="i-lucide-file-text">
      <slot name="empty" />
    </EmptyState>
  </div>
  <p v-else-if="plain" data-testid="article-rich-text-plain" class="whitespace-pre-line">
    {{ safeHtml }}
  </p>
  <div
    v-else
    data-testid="article-rich-text"
    :class="variant === 'comment' ? 'comment-rich' : ['article-rich-text leading-relaxed', { 'article-rich-text--reading': variant === 'reading' }]"
    @click="handleRichTextClick"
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
.article-rich-text :deep(pre) {
  max-width: 100%;
  margin-block: 1.125rem;
  overflow-x: auto;
  padding: 1rem 1.25rem;
  background-color: var(--rich-pre-bg);
  border-radius: 1.125rem;
  line-height: 1.65;
}
.article-rich-text :deep(pre code) { padding: 0; background: none; color: inherit; border-radius: 0; font-size: 0.875em; }
.article-rich-text :deep(hr) { margin-block: 1.5rem; height: 1px; border: 0; background-color: var(--rich-hr-bg); }
.article-rich-text :deep(details [data-details-body] > :last-child),
.article-rich-text :deep([data-hide] > :last-child),
.article-rich-text :deep(blockquote > :last-child) { margin-bottom: 0; }
.article-rich-text :deep(blockquote p:not(:last-child)) { margin-bottom: 0.65em; }
/* 正文放在带内边距的区块里：开头的标题、段落不再叠一层上外边距；普通行内超链接统一由 rich-text-blocks.css 提供 */
.article-rich-text > :deep(:first-child) {
  margin-top: 0;
}
/* @ 提及：做成柔和无边框色阶胶囊，和正文里的普通外链区分开 */
.article-rich-text :deep(a.rich-text-mention) {
  padding: 0.08em 0.48em;
  border-radius: 9999px;
  background-color: var(--rich-mention-bg);
  color: var(--rich-mention-fg);
  text-decoration: none;
  font-weight: 500;
  transition: background-color var(--ui-duration-fast, 160ms) var(--md-motion-emphasized);
}
.article-rich-text :deep(a.rich-text-mention:hover) {
  filter: brightness(0.96);
}
.article-rich-text :deep(strong),
.article-rich-text :deep(b) {
  font-weight: 600;
  color: inherit;
}
.article-rich-text :deep(blockquote strong),
.article-rich-text :deep(blockquote b) {
  color: var(--quote-strong);
}
.article-rich-text :deep(ul),
.article-rich-text :deep(ol) {
  margin: 0.5em 0;
  padding-left: 1.5em;
}
.article-rich-text :deep(ul) { list-style: disc; }
.article-rich-text :deep(ol) { list-style: decimal; }
.article-rich-text :deep(img) {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 0.75rem auto;
  border-radius: 0.5rem;
  cursor: zoom-in;
}
.article-rich-text :deep(a img),
.article-rich-text :deep([data-spoiler]:not([data-revealed]) img) {
  cursor: pointer;
}
.article-rich-text :deep(code) {
  padding: 0.12em 0.38em;
  background-color: var(--rich-code-bg);
  border-radius: 0.375rem;
  font-size: 0.875em;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}
.article-rich-text :deep(blockquote code),
.article-rich-text :deep(blockquote pre) {
  background-color: var(--quote-code-bg);
  color: var(--quote-strong);
}
.article-rich-text :deep(blockquote pre code) {
  background: none;
}
.article-rich-text--reading {
  color: var(--md-sys-color-on-surface);
  font-family: var(--reader-font-family, inherit);
  font-size: var(--reader-font-size, clamp(1rem, 0.96rem + 0.2vw, 1.125rem));
  line-height: var(--reader-line-height, 1.95);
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
.article-rich-text--reading :deep(blockquote) { margin-block: 1.35em; }
.article-rich-text--reading :deep(blockquote > :last-child) { margin-bottom: 0; }
.article-rich-text--reading :deep(img) {
  margin: 2rem auto;
  border-radius: var(--md-sys-shape-large);
}
/* 富文本与纯文本评论使用相同的行内表情尺寸，附件图片独立限宽。 */
.comment-rich { overflow-wrap: anywhere; }
.comment-rich :deep(p) { margin: 0.25rem 0; }
.comment-rich :deep(img) {
  max-width: min(100%, 20rem);
  border-radius: 0.625rem;
  margin: 0.375rem 0;
  cursor: zoom-in;
}
.comment-rich :deep(a img) {
  cursor: pointer;
}
.comment-rich :deep(img[data-smiley]) {
  display: inline-block;
  width: auto;
  height: 1.75rem;
  max-width: 100%;
  margin: -0.25rem 0;
  border-radius: 0;
  vertical-align: text-bottom;
  cursor: default;
}
.comment-rich :deep(img[data-smiley="经典"]) { height: 1.5rem; margin-block: -0.125rem; }
.comment-rich :deep(code) {
  padding: 0.1em 0.35em;
  background-color: var(--rich-code-bg);
  border-radius: 0.375rem;
  font-size: 0.875em;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}
.comment-rich :deep(pre) {
  max-width: 100%;
  margin-block: 0.5rem;
  overflow-x: auto;
  padding: 0.75rem 1rem;
  background-color: var(--rich-pre-bg);
  border-radius: var(--md-sys-shape-medium);
}
.comment-rich :deep(pre code) { padding: 0; background: none; border-radius: 0; }
.comment-rich :deep(blockquote strong),
.comment-rich :deep(blockquote b) { color: var(--quote-strong); }
.comment-rich :deep(blockquote code),
.comment-rich :deep(blockquote pre) { background-color: var(--quote-code-bg); color: var(--quote-strong); }
.comment-rich :deep(blockquote pre code) { background: none; }
.comment-rich :deep(a.rich-text-mention) {
  padding: 0.08em 0.45em;
  border-radius: 9999px;
  background-color: var(--rich-mention-bg);
  color: var(--rich-mention-fg);
  text-decoration: none;
  font-weight: 500;
}
.comment-rich :deep(a.rich-text-mention:hover) { filter: brightness(0.96); }
</style>
