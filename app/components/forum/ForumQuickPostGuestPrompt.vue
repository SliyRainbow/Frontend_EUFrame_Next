<script setup lang="ts">
import { useI18n } from '#imports'
import ContentPublisherAvatar from '../content/common/ContentPublisherAvatar.vue'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'

const { t } = useI18n()
const { openAuthDialog } = useAuthDialog()
</script>

<template>
  <section data-testid="forum-quick-post" class="forum-quick-post" :aria-label="t('forum.quickPost.heading')">
    <ContentPublisherAvatar class="forum-quick-post__avatar" />
    <button type="button" class="forum-quick-post__guest-prompt" @click="openAuthDialog('login')">
      <UIcon name="i-lucide-pen-line" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
      <span class="truncate">{{ t('forum.feed.composePromptShort') }}</span>
      <md-ripple />
    </button>
    <md-filled-button data-testid="forum-compose-button" @click="openAuthDialog('login')">
      {{ t('forum.compose') }}
    </md-filled-button>
  </section>
</template>

<style scoped>
.forum-quick-post { display: flex; align-items: center; gap: 0.75rem; border-radius: var(--md-sys-shape-large); background: var(--md-sys-color-surface-container-low); padding: 0.875rem 1.125rem; color: var(--md-sys-color-on-surface); }
.forum-quick-post__avatar { width: 2.25rem; height: 2.25rem; flex-shrink: 0; }
.forum-quick-post__guest-prompt { position: relative; display: inline-flex; min-width: 0; min-height: 2.625rem; flex: 1; align-items: center; gap: 0.625rem; overflow: hidden; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-surface-container); padding-inline: 1rem; color: var(--md-sys-color-on-surface-variant); font-size: 0.875rem; text-align: left; cursor: pointer; transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized), color var(--ui-duration-fast) var(--md-motion-emphasized); }
.forum-quick-post__guest-prompt:hover { background: var(--md-sys-color-surface-container-high); color: var(--md-sys-color-on-surface); }
.forum-quick-post button:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
@media (max-width: 639px) {
  .forum-quick-post { padding: 0.75rem; gap: 0.5rem; border-radius: var(--md-sys-shape-large); }
  .forum-quick-post__guest-prompt { font-size: 0.75rem; padding-inline: 0.75rem; }
}
@media (prefers-reduced-motion: reduce) {
  .forum-quick-post__guest-prompt { transition: none; }
}
</style>
