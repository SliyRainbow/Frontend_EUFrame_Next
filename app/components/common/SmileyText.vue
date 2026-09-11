<script setup lang="ts">
/**
 * 渲染含 [g=分类/文件] 表情短代码的纯文本：文字原样输出（继承父级排版），
 * 命中白名单的代码替换为行内表情图。不走 v-html，天然无 XSS 面。
 *
 * `mentions` 是权威提及名单（服务端返回），命中的 "@昵称" 渲染成指向个人主页的链接；
 * 不传就是纯表情渲染。
 */
import { computed } from 'vue'
import { splitSmileyText } from '../../utils/smilies'
import type { MentionRef } from '../../utils/mention-tokens'

const props = defineProps<{ text: string, mentions?: MentionRef[] }>()

const segments = computed(() => splitSmileyText(props.text, props.mentions ?? []))

/**
 * 经典 QQ 表情（56px 源）行内 24px；小马等贴纸类（70px 源）28px。
 * 负外边距把图片对行盒的高度贡献压回正文行高（text-sm 的 20px），
 * 避免含表情的行被撑高、把内容和昵称之间的间距顶大。
 */
function smileyClass(category?: string): string {
  return category === '经典' ? 'h-6 -my-0.5' : 'h-7 -my-1'
}
</script>

<template>
  <span data-testid="smiley-text">
    <template v-for="(segment, index) in segments" :key="index">
      <img
        v-if="segment.type === 'smiley'"
        :src="segment.url"
        :alt="segment.text"
        :title="segment.file"
        :class="['inline-block w-auto select-none align-text-bottom', smileyClass(segment.category)]"
        loading="lazy"
        decoding="async"
      >
      <NuxtLink
        v-else-if="segment.type === 'mention'"
        :to="`/user/${segment.userId}`"
        data-testid="smiley-mention"
        class="rich-text-mention rounded-full bg-[var(--md-sys-color-primary-container)] px-1.5 py-[0.05em] font-medium text-[var(--md-sys-color-on-primary-container)] no-underline transition hover:brightness-[0.96]"
      >{{ segment.text }}</NuxtLink>
      <template v-else>{{ segment.text }}</template>
    </template>
  </span>
</template>
