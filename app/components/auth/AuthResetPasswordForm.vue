<script setup lang="ts">
import { useI18n } from '#imports'

const { t } = useI18n()
</script>

<template>
  <section data-testid="auth-reset-form" class="rounded-[12px] bg-amber-50 px-4 py-3 text-sm font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
    {{ t('auth.reset.unavailable') }}
  </section>
</template>
