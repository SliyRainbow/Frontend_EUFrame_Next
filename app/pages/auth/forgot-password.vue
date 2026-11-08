<script setup lang="ts">
import { definePageMeta } from '#imports'
import AuthPage from '../../components/auth/AuthPage.vue'

definePageMeta({ layout: 'default' })
</script>

<template>
  <AuthPage mode="forgot-password" />
</template>
