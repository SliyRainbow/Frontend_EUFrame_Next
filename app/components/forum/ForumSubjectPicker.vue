<script setup lang="ts">
import { defineAsyncComponent, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useAuthSession } from '../../composables/auth/useAuthSession'

const ForumSubjectPickerDialog = defineAsyncComponent(() => import('./ForumSubjectPickerDialog.vue'))

const props = withDefaults(defineProps<{ modelValue: string, disabled?: boolean }>(), { disabled: false })
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const { t } = useI18n()
const { sessionKey } = useAuthSession()
const open = ref(false)
const dialogMounted = ref(false)

function choose(value: string) {
  if (props.disabled) return
  emit('update:modelValue', value)
  open.value = false
}

function begin() {
  if (props.disabled) return
  dialogMounted.value = true
  open.value = true
}

watch(sessionKey, () => { open.value = false }, { flush: 'sync' })
watch(() => props.disabled, (disabled) => { if (disabled) open.value = false })
</script>

<template>
  <slot name="trigger" :open="begin">
    <button
      type="button"
      data-testid="forum-subject-picker"
      class="forum-subject-picker"
      :class="{ 'forum-subject-picker--selected': Boolean(modelValue) }"
      :disabled="disabled"
      :aria-label="modelValue ? t('forum.subject.change', { name: modelValue }) : t('forum.subject.choose')"
      @click="begin"
    >
      <UIcon name="i-lucide-hash" class="size-3.5 shrink-0 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
      <span class="truncate">{{ modelValue || t('forum.editor.topicLabel') }}</span>
      <md-ripple :disabled="disabled" />
    </button>
  </slot>
  <ForumSubjectPickerDialog
    v-if="dialogMounted"
    :open="open"
    :model-value="modelValue"
    :disabled="disabled"
    @close="open = false"
    @select="choose"
  />
</template>

<style scoped>
.forum-subject-picker {
  position: relative;
  display: inline-flex;
  min-height: 2.25rem;
  max-width: 12rem;
  align-items: center;
  gap: 0.375rem;
  overflow: hidden;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-surface-container);
  padding-inline: 0.75rem;
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--md-sys-color-on-surface);
  cursor: pointer;
  transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized), color var(--ui-duration-fast) var(--md-motion-emphasized);
}
.forum-subject-picker:hover:not(:disabled) { background: var(--md-sys-color-surface-container-high); }
.forum-subject-picker--selected { background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); font-weight: 600; }
.forum-subject-picker--selected:hover:not(:disabled) { background: var(--md-sys-color-surface-container-highest); }
@supports (color: color-mix(in srgb, black, white)) {
  .forum-subject-picker--selected:hover:not(:disabled) { background: color-mix(in srgb, var(--md-sys-color-primary) 12%, var(--md-sys-color-secondary-container)); }
}
.forum-subject-picker:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.forum-subject-picker:disabled { opacity: 0.5; cursor: not-allowed; }
@media (prefers-reduced-motion: reduce) {
  .forum-subject-picker { transition: none; }
}
</style>
