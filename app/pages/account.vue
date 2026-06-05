<script setup lang="ts">
/**
 * 用户中心父路由：/account/*。
 *
 * 这里把 AccountShell（顶部 hero + 左栏统计/钱包/菜单）固定挂载，
 * 右侧主区由 <NuxtPage /> 渲染当前激活的子路由。切换 tab 时只有 NuxtPage
 * 这一块卸载/重渲染，外层 AccountShell 与其状态（已加载的 profile 数据等）
 * 全部保持原样。
 *
 * 中间件放在父路由上即可，子路由继承——避免每个子页都写一次 middleware: 'auth'。
 *
 * SEO：父路由设置默认 hub title（"${nickname} 的用户中心"），robots:noindex。
 * 子路由通过 useSeo 覆盖 title 为各自模块名（"资料设置 - 用户中心"等），robots 也会再次声明。
 */
import { definePageMeta, useI18n } from '#imports'
import AccountShell from '../components/account/AccountShell.vue'
import { useCurrentUserProfile } from '../composables/user/useCurrentUserProfile'
import { useSeo } from '../composables/ui/useSeo'

definePageMeta({
  middleware: 'auth'
})

const { t } = useI18n()
const { profile } = useCurrentUserProfile()

useSeo({
  title: () => t('seo.account.hubTitle', { nickname: profile.value?.nickname ?? '' }),
  robots: 'noindex,follow'
})
</script>

<template>
  <AccountShell>
    <NuxtPage />
  </AccountShell>
</template>
