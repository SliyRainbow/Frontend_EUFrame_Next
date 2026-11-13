<script setup lang="ts">
/**
 * 账号中心父路由，持有共享 AccountShell 和认证元数据。
 *
 * 子路由替换主内容并设置自身标题；账号页面禁止搜索引擎索引。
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
