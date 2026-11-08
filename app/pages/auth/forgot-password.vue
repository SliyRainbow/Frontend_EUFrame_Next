<script setup lang="ts">
import { definePageMeta } from '#imports'
import { useAuthEntry } from '../../composables/auth/useAuthEntry'

// 直达 /auth/forgot-password 时打开找回密码弹窗，页面本身不再渲染表单（见 useAuthEntry）
definePageMeta({ layout: 'default' })
useAuthEntry('forgot-password')
</script>

<template>
  <div />
</template>
