<script setup lang="ts">
/**
 * /account 的 hub 页面：
 * - 桌面端：自动跳到 /account/wallet（让右侧主区有内容）
 * - 移动端：保持空内容；外层 AccountShell 检测到 isAccountHub 时
 *   只显示菜单卡（hero + stats + wallet card + nav），不渲染 main 区。
 *
 * 用 onMounted 而不是 navigateTo 同步调用，避免 SSR 期间就强制重定向，
 * 让移动端 SSR 渲染时能正确停在 hub。
 */
import { onMounted } from 'vue'
import { definePageMeta, useRouter } from '#imports'

definePageMeta({})

const router = useRouter()

onMounted(() => {
  if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
    void router.replace('/account/wallet')
  }
})
</script>

<template>
  <div data-testid="account-hub" />
</template>
