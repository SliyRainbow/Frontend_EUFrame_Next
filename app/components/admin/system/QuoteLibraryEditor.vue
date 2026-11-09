<script setup lang="ts">
import { useI18n } from '#imports'
import { SITE_QUOTE_LIMITS, type SiteQuote } from '../../../features/system/model/site-quotes'

const props = defineProps<{ modelValue: SiteQuote[], disabled: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [entries: SiteQuote[]] }>()
const { t } = useI18n()

function update(index: number, field: keyof SiteQuote, event: Event) {
  const value = (event.target as EventTarget & { value?: string }).value ?? ''
  emit('update:modelValue', props.modelValue.map((entry, i) => i === index ? { ...entry, [field]: value } : entry))
}
</script>

<!-- Material Web uses native icon slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div data-testid="quote-library-editor" class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.system.quotes.count', { count: modelValue.length, max: SITE_QUOTE_LIMITS.entries }) }}</p>
      <md-outlined-button type="button" data-testid="quote-add" :disabled="disabled || modelValue.length >= SITE_QUOTE_LIMITS.entries" @click="emit('update:modelValue', [...modelValue, { text: '', source: '' }])">
        <UIcon slot="icon" name="i-lucide-plus" />{{ t('admin.system.quotes.add') }}
      </md-outlined-button>
    </div>
    <p v-if="!modelValue.length" class="rounded-xl bg-[var(--md-sys-color-surface-container)] p-4 text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.system.quotes.empty') }}</p>
    <div v-for="(entry, index) in modelValue" :key="index" class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 rounded-xl bg-[var(--md-sys-color-surface-container)] p-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto]">
      <md-outlined-text-field
        :data-testid="`quote-text-${index}`" class="col-span-2 min-w-0 w-full sm:col-span-1" type="textarea" rows="2"
        :label="t('admin.system.quotes.text', { number: index + 1 })" :value.prop="entry.text" :maxlength="SITE_QUOTE_LIMITS.text"
        required :disabled.prop="disabled" @input="update(index, 'text', $event)"
      />
      <md-outlined-text-field
        :data-testid="`quote-source-${index}`" class="min-w-0 w-full" :label="t('admin.system.quotes.source')"
        :value.prop="entry.source" :maxlength="SITE_QUOTE_LIMITS.source" :disabled.prop="disabled" @input="update(index, 'source', $event)"
      />
      <md-icon-button type="button" :data-testid="`quote-remove-${index}`" :aria-label="t('admin.system.quotes.remove', { number: index + 1 })" :disabled.prop="disabled" @click="emit('update:modelValue', modelValue.filter((_, i) => i !== index))">
        <UIcon name="i-lucide-trash-2" />
      </md-icon-button>
    </div>
  </div>
</template>
