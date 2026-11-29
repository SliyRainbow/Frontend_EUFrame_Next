<script setup lang="ts">
import RichTextContent from '../common/RichTextContent.vue'
import { forumHiddenRuleLabels } from '../../features/forum/presentation/hidden-content'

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
