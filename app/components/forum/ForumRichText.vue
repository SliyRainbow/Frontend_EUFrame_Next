<script setup lang="ts">
import RichTextContent from '../shared/RichTextContent.vue'
import { forumHiddenRuleLabels } from '../../features/forum/presentation/hiddenContent'

defineProps<{
  html: string | null | undefined
  variant?: 'default' | 'reading'
}>()
</script>

<template>
  <div data-testid="forum-rich-text">
    <RichTextContent :html="html" :variant="variant" :locked-rule-labels="forumHiddenRuleLabels" />
  </div>
</template>
