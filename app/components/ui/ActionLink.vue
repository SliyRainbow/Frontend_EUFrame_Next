<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import UIcon from '../UIcon.vue'

withDefaults(defineProps<{
  to: RouteLocationRaw
  icon?: string
  variant?: 'filled' | 'tonal' | 'text'
}>(), { icon: '', variant: 'filled' })
</script>

<template>
  <NuxtLink :to="to" class="ui-action" :class="`ui-action--${variant}`">
    <slot />
    <UIcon v-if="icon" :name="icon" class="size-4 shrink-0" aria-hidden="true" />
    <md-ripple />
  </NuxtLink>
</template>
