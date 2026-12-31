<script setup lang="ts">
import UIcon from './UIcon.vue'

withDefaults(defineProps<{ title?: string, message?: string, icon?: string, compact?: boolean }>(), {
  title: undefined, message: undefined, icon: '', compact: false
})
</script>

<template>
  <div class="ui-state" :class="{ 'ui-state--compact': compact }">
    <div v-if="icon || $slots.icon" class="ui-state__symbol" aria-hidden="true">
      <slot name="icon">
        <UIcon :name="icon" :class="compact ? 'size-5' : 'size-8'" />
      </slot>
    </div>
    <div class="ui-state__body">
      <h2 v-if="title" class="text-lg font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ title }}
      </h2>
      <p v-if="message" class="text-sm leading-6">
        {{ message }}
      </p>
      <slot />
    </div>
    <div v-if="$slots.actions" class="ui-state__actions">
      <slot name="actions" />
    </div>
  </div>
</template>
