<script setup lang="ts">
import { definePageMeta } from '#imports'
import { useAuthEntry } from '../../composables/auth/useAuthEntry'

// 直达 /auth/login 时打开登录弹窗，页面本身不再渲染表单（见 useAuthEntry）
definePageMeta({ layout: 'default' })
useAuthEntry('login')
</script>

<template>
  <div />
</template>
