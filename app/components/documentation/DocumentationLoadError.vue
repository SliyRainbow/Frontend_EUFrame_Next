<script setup lang="ts">
import { useI18n } from '#imports'

withDefaults(defineProps<{ notFound?: boolean }>(), { notFound: false })
const emit = defineEmits<{ retry: [] }>()
const { t } = useI18n()
</script>

<template>
  <div data-testid="documentation-load-error" class="flex min-h-80 w-full flex-col items-center justify-center gap-5 px-5 py-10 text-center">
    <div class="flex size-16 shrink-0 items-center justify-center rounded-full bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true">
      <UIcon :name="notFound ? 'i-mdi-file-document-outline' : 'i-mdi-cloud-off-outline'" class="size-8" />
    </div>
    <div role="alert" class="max-w-sm space-y-2">
      <h2 class="text-lg font-semibold text-[var(--md-sys-color-on-surface)]">{{ t(notFound ? 'documentation.empty' : 'documentation.loadErrorTitle') }}</h2>
      <p class="text-sm leading-6 text-[var(--md-sys-color-on-surface-variant)]">{{ t(notFound ? 'documentation.notFoundHint' : 'documentation.loadErrorHint') }}</p>
    </div>
    <md-filled-button type="button" class="shrink-0" @click="emit('retry')">
      <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- Material Web uses a native icon slot. -->
      <UIcon slot="icon" name="i-mdi-refresh" aria-hidden="true" />
      {{ t('documentation.retry') }}
    </md-filled-button>
  </div>
</template>
