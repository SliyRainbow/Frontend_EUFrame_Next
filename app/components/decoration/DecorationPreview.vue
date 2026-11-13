<script setup lang="ts">
/**
 * 一件装扮的样子：头像框套在头像上、头衔挂在名字旁。
 *
 * 商城、衣柜、后台编辑共用。头像与昵称用当前用户自己的（没登录或没头像用占位），
 * 买之前就看得出戴在自己身上是什么样。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import AvatarFrameOverlay from './AvatarFrameOverlay.vue'
import UserTitleBadge from './UserTitleBadge.vue'
import type { DecorationItem } from '../../features/decoration/model/decoration'

const props = withDefaults(defineProps<{
  item: Pick<DecorationItem, 'kind' | 'imageUrl' | 'titleText' | 'color'>
  avatarUrl?: string | null
  nickname?: string | null
}>(), { avatarUrl: null, nickname: null })

const { t } = useI18n()

const title = computed(() => (props.item.kind === 'USER_TITLE' && props.item.titleText && props.item.color
  ? { text: props.item.titleText, color: props.item.color }
  : null))
</script>

<template>
  <div data-testid="decoration-preview" class="grid place-items-center">
    <div v-if="item.kind === 'AVATAR_FRAME'" class="relative size-16">
      <img v-if="avatarUrl" loading="lazy" decoding="async" :src="avatarUrl" alt="" class="size-16 rounded-full object-cover">
      <div
        v-else
        class="grid size-16 place-items-center rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]"
      >
        <UIcon name="i-lucide-user" class="size-8 opacity-60" />
      </div>
      <AvatarFrameOverlay :src="item.imageUrl" />
    </div>

    <div v-else class="flex items-center gap-1.5 text-sm font-semibold">
      <span class="text-[var(--md-sys-color-on-surface)]">{{ nickname || t('decoration.preview.nickname') }}</span>
      <UserTitleBadge :title="title" />
    </div>
  </div>
</template>
