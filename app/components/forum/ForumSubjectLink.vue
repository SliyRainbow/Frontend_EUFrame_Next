<script setup lang="ts">
import { useI18n } from '#imports'
import { forumSubjectRoute } from '../../features/forum/model/forum-subject'

defineProps<{ id: string; name: string }>()
const { t } = useI18n()
</script>

<template>
  <NuxtLink :to="forumSubjectRoute(id)" :aria-label="t('forum.subject.browse', { name })" class="forum-subject-link" data-testid="forum-subject-link"># {{ name }}</NuxtLink>
</template>

<style scoped>
.forum-subject-link { position: relative; z-index: 2; display: inline-block; max-width: 100%; border-radius: var(--md-sys-shape-full); padding: 0.125rem 0.5rem; background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); font-size: 0.75rem; overflow-wrap: anywhere; }
.forum-subject-link:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
</style>
