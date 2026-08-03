<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { computed, useAttrs } from 'vue'
import { resolveMdiIcon } from '../plugins/icon.client'

defineOptions({ inheritAttrs: false })
const props = defineProps<{ name: string }>()
const attrs = useAttrs()
const icon = computed(() => resolveMdiIcon(props.name))
</script>

<template>
  <Icon v-bind="attrs" :icon="icon" :aria-hidden="attrs['aria-label'] ? undefined : 'true'" />
</template>
