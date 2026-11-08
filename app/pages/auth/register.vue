<script setup lang="ts">
import { definePageMeta } from '#imports'
import { useAuthEntry } from '../../composables/auth/useAuthEntry'

// 直达 /auth/register 时打开注册弹窗，页面本身不再渲染表单（见 useAuthEntry）
definePageMeta({ layout: 'default' })
useAuthEntry('register')
</script>

<template>
  <div />
</template>
