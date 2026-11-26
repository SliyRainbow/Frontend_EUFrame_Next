<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import { useFooterQuote } from '../../composables/system/useFooterQuote'

const { t } = useI18n()
const { quote, canChange, nextQuote } = useFooterQuote()
const fullQuote = computed(() => quote.value ? `${quote.value.text}${quote.value.source ? ` —— ${quote.value.source}` : ''}` : '')
</script>

<template>
  <button
    v-if="quote" type="button" data-testid="footer-quote" class="footer-quote"
    :aria-label="fullQuote" :aria-description="canChange ? t('footer.nextQuote') : undefined"
    :title="canChange ? `${fullQuote}\n${t('footer.nextQuote')}` : fullQuote" :disabled="!canChange" @click="nextQuote"
  >
    <span class="footer-quote__content">
      <span data-testid="footer-quote-text">{{ quote.text }}</span>
      <span v-if="quote.source" data-testid="footer-quote-source" class="footer-quote__source"> —— {{ quote.source }}</span>
    </span>
  </button>
</template>

<style scoped>
.footer-quote {
  display: flex;
  min-width: 0;
  min-height: 2rem;
  width: 100%;
  align-items: center;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;
}
.footer-quote:disabled { cursor: default; }
.footer-quote:not(:disabled):hover { color: var(--md-sys-color-primary); }
.footer-quote:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 3px;
  border-radius: var(--md-sys-shape-extra-small);
}
.footer-quote__content {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.footer-quote__source { opacity: 0.75; }
@media (min-width: 1024px) {
  .footer-quote {
    width: auto;
    max-width: 100%;
    margin-left: auto;
    justify-content: flex-end;
    text-align: end;
  }
}
@media (max-width: 1023px) {
  .footer-quote__content {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
</style>
