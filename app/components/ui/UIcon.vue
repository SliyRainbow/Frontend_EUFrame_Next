<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { computed, useAttrs } from 'vue'
import { resolveLocalIcon } from '../../utils/iconRegistry'

defineOptions({ inheritAttrs: false })
const props = defineProps<{ name: string }>()
const attrs = useAttrs()
const icon = computed(() => resolveLocalIcon(props.name))
</script>

<template>
  <Icon v-bind="attrs" :icon="icon" :ssr="true" :aria-hidden="attrs['aria-label'] ? undefined : 'true'" />
</template>
