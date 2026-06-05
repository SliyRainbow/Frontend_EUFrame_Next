<script setup lang="ts">
/**
 * 系统设置入口：本身不渲染内容，重定向到首个分组。
 *
 * 设置分组已提升为侧栏「系统配置」的二级菜单（/admin/system/<sectionKey>），
 * 裸访问 /admin/system 时落到 schema 的第一个分组，保持旧链接 / 侧栏父项可达。
 */
import { definePageMeta, navigateTo } from '#imports'
import { systemSettingsSchema } from '../../../config/system-settings-schema'

definePageMeta({
  layout: 'admin',
  middleware: ['admin']
})

await navigateTo(`/admin/system/${systemSettingsSchema[0]?.key ?? 'site_basic'}`, { replace: true })
</script>

<template>
  <div data-testid="admin-system-redirect" />
</template>
