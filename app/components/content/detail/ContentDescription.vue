<script setup lang="ts">
import RichTextContent from '../../common/RichTextContent.vue'
import EmptyState from '../../ui/EmptyState.vue'

withDefaults(defineProps<{
  testIdPrefix: string
  html: string
  loading?: boolean
  emptyText?: string
}>(), { loading: false, emptyText: '' })

</script>

<template>
  <section
    v-if="loading || html.trim() || $slots.default || emptyText"
    :data-testid="`${testIdPrefix}-description`"
    class="content-description space-y-5 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 text-base text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
  >
    <div v-if="loading" :data-testid="`${testIdPrefix}-description-skeleton`" class="space-y-5" aria-hidden="true">
      <div class="space-y-2.5">
        <div class="ef-shimmer h-4 w-full rounded" />
        <div class="ef-shimmer h-4 w-3/4 rounded" />
      </div>
    </div>
    <template v-else>
      <RichTextContent v-if="html.trim()" :html="html" />
      <EmptyState v-else-if="emptyText" compact icon="i-lucide-file-text" :message="emptyText" />
      <slot />
    </template>
  </section>
</template>

<style scoped>
/* Conditional metadata slots may contain only Vue comment anchors. */
.content-description:empty { display: none; }
</style>
