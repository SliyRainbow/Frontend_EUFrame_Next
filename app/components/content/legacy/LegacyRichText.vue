<script setup lang="ts">
/**
 * ⚠️ DEPRECATED / TRANSITIONAL — 配合 useLegacyRichText 的渲染包装组件。
 *
 * 用途：把 tb_resource.summary / content 这类**从 WordPress 迁移过来的脏 HTML**
 * 渲染到页面。调用方不要直接 v-html，统一走这个组件，未来切到 Tiptap+JSON 时
 * 只动这一处实现，所有用到简介的地方零修改。
 *
 * 边界：
 *   - 仅用于"老数据兼容"。新投稿系统产生的 content_json（结构化）走另一个 RichText
 *     渲染组件（待实现），不要复用本组件。
 *   - 组件刻意放在 components/content/legacy/ 下，命名带 `Legacy` 前缀，作为废弃信号。
 *   - 渲染过程依赖浏览器 DOM（DOMParser），SSR 上下文走纯文本兜底，避免双端不一致。
 *
 * 使用：
 *   <LegacyRichText :html="detail.description" />
 *
 * 投稿系统上线后的迁移路径：
 *   1. 跑数据迁移脚本：HTML -> Tiptap JSON 写入 content_json。
 *   2. 新建 RichTextRenderer.vue 按节点树渲染。
 *   3. 调用方从 LegacyRichText 切到 RichTextRenderer，本组件 + composables/legacy 整体删除。
 */
import { computed } from 'vue'
import { renderLegacyRichText } from '../../../composables/legacy/useLegacyRichText'

const props = withDefaults(defineProps<{
  /** 来自后端的脏 HTML 字符串。null/undefined/空串都视为"无简介"。 */
  html: string | null | undefined
  /** 强制纯文本模式——给 SEO meta、列表预览这种不允许富文本的场景用。 */
  plain?: boolean
}>(), {
  plain: false
})

const safeHtml = computed(() => renderLegacyRichText(props.html, { asPlainText: props.plain }))
const isEmpty = computed(() => !safeHtml.value.trim())
</script>

<template>
  <div v-if="isEmpty" data-testid="legacy-rich-text-empty" class="text-slate-400 dark:text-slate-500">
    <slot name="empty" />
  </div>
  <p v-else-if="plain" data-testid="legacy-rich-text-plain" class="whitespace-pre-line">{{ safeHtml }}</p>
  <!--
    富文本渲染：v-html 已经走过白名单 sanitizer（useLegacyRichText.renderLegacyRichText）。
    样式靠下面的 :deep() 接管标签外观——B 站采集来的 inline class / data-v-* 已被剥光，所以
    这里靠纯标签选择器就能控制视觉，不需要按 class 配色。
  -->
  <div
    v-else
    data-testid="legacy-rich-text"
    class="legacy-rich-text leading-relaxed"
    v-html="safeHtml"
  />
</template>

<style scoped>
/* 给清洗后剩下的语义标签一套兜底排版——B 站迁移过来的简介普遍密集换行 + 加粗，
   line-height 给宽一点；<a> 走站内蓝色链接色，跟其它正文链接形态对齐。 */
.legacy-rich-text :deep(a) {
  color: rgb(37 99 235); /* blue-600 */
  text-decoration: underline;
  text-underline-offset: 2px;
}
.legacy-rich-text :deep(a:hover) {
  color: rgb(29 78 216); /* blue-700 */
}
.legacy-rich-text :deep(strong),
.legacy-rich-text :deep(b) {
  font-weight: 600;
  color: inherit;
}
.legacy-rich-text :deep(ul),
.legacy-rich-text :deep(ol) {
  margin: 0.5em 0;
  padding-left: 1.5em;
}
.legacy-rich-text :deep(ul) { list-style: disc; }
.legacy-rich-text :deep(ol) { list-style: decimal; }
.legacy-rich-text :deep(blockquote) {
  margin: 0.5em 0;
  padding-left: 0.75em;
  border-left: 3px solid rgb(226 232 240); /* slate-200 */
  color: rgb(100 116 139); /* slate-500 */
}
.legacy-rich-text :deep(code) {
  padding: 0.1em 0.3em;
  background: rgb(241 245 249); /* slate-100 */
  border-radius: 0.25rem;
  font-size: 0.9em;
}
</style>
