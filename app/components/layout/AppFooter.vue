<script setup lang="ts">
import { useI18n } from '#imports'

const { t } = useI18n()
</script>

<template>
  <footer
    data-testid="app-footer"
    class="flex h-10 items-center justify-between border-t border-slate-200 bg-white px-4 text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500"
  >
    <span>{{ t('footer.copyright') }}</span>
    <nav class="flex items-center gap-3" aria-label="Footer links">
      <a href="#">{{ t('footer.terms') }}</a>
      <a href="#">{{ t('footer.privacy') }}</a>
      <a href="#">{{ t('footer.contact') }}</a>
    </nav>
  </footer>
</template>
