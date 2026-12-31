<script setup lang="ts">
import { computed, nextTick, ref, toRef, useId, watch } from 'vue'
import { navigateTo, useI18n } from '#imports'
import FormErrorAlert from '../ui/FormErrorAlert.vue'
import UMdMenu from '../ui/UMdMenu.vue'
import ContentPublisherAvatar from '../content/common/ContentPublisherAvatar.vue'
import UnsavedChangesGuard from '../ui/UnsavedChangesGuard.vue'
import ForumSubjectPicker from './ForumSubjectPicker.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'
import { useForumModeration } from '../../composables/forum/useForumModeration'
import { useForumQuickPost } from '../../composables/forum/useForumQuickPost'
import { useForumQuickPostHandoff } from '../../composables/forum/useForumQuickPostHandoff'
import { useAutoGrowTextarea } from '../../composables/ui/useAutoGrowTextarea'
import { useUploadPolicy } from '../../composables/system/useUploadPolicy'
import { QUICK_POST_IMAGE_LIMIT, QUICK_POST_TEXT_LIMIT, FORUM_TITLE_MAX_LENGTH } from '../../features/forum/model/topicWriting'
import type { ForumBoard, ForumTopicDetail } from '../../features/forum/api/forum'

const props = withDefaults(defineProps<{ boards: ForumBoard[], activeBoard: string | null, boardsPending: boolean, activeSubject?: string }>(), { activeSubject: '' })
const emit = defineEmits<{ published: [topic: ForumTopicDetail] }>()
const { t } = useI18n()
const { isAuthenticated, currentUser, sessionKey } = useAuthSession()
const { openAuthDialog } = useAuthDialog()
const { canModerate } = useForumModeration({ immediate: true })
const handoff = useForumQuickPostHandoff()
const form = useForumQuickPost({ boards: toRef(props, 'boards'), activeBoard: toRef(props, 'activeBoard'), activeSubject: toRef(props, 'activeSubject'), canModerate })
const { board, type, title, topicName, text, cover, images, error, result, busy, dirty, submitting, postingRestrictionReason, accept } = form
const handoffDisabled = computed(() =>
  busy.value
  || Boolean(postingRestrictionReason.value)
  || (!props.boardsPending && (!form.postableBoards.value.length || (Boolean(board.value) && !form.boardAllowed.value)))
)
const showTextCount = computed(() => text.value.length >= QUICK_POST_TEXT_LIMIT * 0.9)
const bodyFocused = ref(false)
const expanded = computed(() => bodyFocused.value || Boolean(title.value.trim() || text.value.trim() || images.value.length))
const { el: textarea } = useAutoGrowTextarea(text, 300)
const policy = useUploadPolicy()
const fileInput = ref<HTMLInputElement | null>(null)
const boardItems = computed(() => {
  const postableSlugs = new Set(form.postableBoards.value.map(item => item.slug))
  return props.boards.map(item => ({
    key: item.slug,
    label: item.name,
    icon: item.icon || 'i-lucide-message-square',
    disabled: !postableSlugs.has(item.slug)
  }))
})
const typeItems = computed(() => [
  { key: 'DISCUSSION', label: t('forum.editor.typeDiscussion'), icon: 'i-lucide-messages-square' },
  { key: 'QUESTION', label: t('forum.editor.typeQuestion'), icon: 'i-lucide-circle-help' }
])

const quickPostErrorId = `forum-quick-post-error-${useId().replaceAll(':', '')}`
const errorSequence = ref(0)
const boardForbiddenMessage = computed(() =>
  !error.value && board.value && !props.boardsPending && !form.boardAllowed.value
    ? t('forum.quickPost.boardForbidden')
    : ''
)
const activeErrorMessage = computed(() => error.value || boardForbiddenMessage.value)

watch(activeErrorMessage, (next) => {
  if (next?.trim()) {
    errorSequence.value += 1
  }
})

async function publish() {
  const created = await form.submit()
  if (created) emit('published', created)
  else if (error.value) errorSequence.value += 1
}
async function openFullEditor(withPoll = false) {
  if (!isAuthenticated.value) {
    openAuthDialog('login')
    return
  }
  if (handoffDisabled.value) return
  const selectedSlug = board.value && form.boardAllowed.value ? board.value : ''
  const readyImages = images.value.filter(image => image.state === 'ready').map(image => image.url)
  const hasDraft = Boolean(
    title.value.trim()
    || text.value.trim()
    || readyImages.length
    || topicName.value.trim()
    || type.value !== 'DISCUSSION'
    || selectedSlug
  )
  if (hasDraft) {
    handoff.save({
      board: selectedSlug,
      type: type.value,
      title: title.value,
      topicName: topicName.value,
      text: text.value,
      images: readyImages,
      cover: readyImages.includes(cover.value) ? cover.value : ''
    }, sessionKey.value)
  } else {
    handoff.clear()
  }
  form.clear()
  await nextTick()
  const query: Record<string, string> = { type: 'FORUM' }
  if (selectedSlug) query.board = selectedSlug
  if (withPoll) query.poll = '1'
  await navigateTo({ path: '/creator/new', query })
}
async function pickFiles(event: Event) {
  const input = event.target as HTMLInputElement
  const selected = Array.from(input.files ?? [])
  input.value = ''
  await form.addImages(selected)
}
function pasteImages(event: ClipboardEvent) {
  const files = Array.from(event.clipboardData?.files ?? []).filter(file => file.type.startsWith('image/'))
  if (files.length) {
    event.preventDefault()
    void form.addImages(files)
  }
}
</script>

<template>
  <section data-testid="forum-quick-post" class="forum-quick-post" :aria-label="t('forum.quickPost.heading')">
    <template v-if="!isAuthenticated">
      <ContentPublisherAvatar class="forum-quick-post__avatar" />
      <button type="button" class="forum-quick-post__guest-prompt" @click="openAuthDialog('login')">
        <UIcon name="i-lucide-pen-line" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
        <span class="truncate">{{ t('forum.feed.composePromptShort') }}</span>
        <md-ripple />
      </button>
      <md-filled-button data-testid="forum-compose-button" @click="openAuthDialog('login')">
        {{ t('forum.compose') }}
      </md-filled-button>
    </template>
    <form v-else class="forum-quick-post__form" @submit.prevent="publish">
      <h2 class="sr-only">
        {{ t('forum.quickPost.heading') }}
      </h2>

      <div v-if="result" data-testid="quick-post-result" role="status" class="forum-quick-post__result">
        <UIcon :name="result.status === 'PENDING' ? 'i-lucide-clock' : 'i-lucide-circle-check'" class="size-4 shrink-0" aria-hidden="true" />
        <span>{{ t(result.status === 'PENDING' ? 'forum.editor.pendingNotice' : 'forum.editor.success') }}</span>
        <NuxtLink :to="result.status === 'PUBLISHED' ? `/community/topic/${result.id}` : '/creator/topics'">{{ t('forum.quickPost.viewResult') }}</NuxtLink>
      </div>

      <div v-if="postingRestrictionReason" data-testid="forum-posting-policy-notice" role="status" class="rounded-[12px] bg-[var(--md-sys-color-surface-container-high)] px-4 py-3 text-sm text-[var(--md-sys-color-on-surface-variant)]">
        {{ postingRestrictionReason }}
      </div>

      <div v-else class="forum-quick-post__composer">
        <ContentPublisherAvatar :src="currentUser?.avatarUrl" class="forum-quick-post__avatar forum-quick-post__avatar--composer" />
        <div class="forum-quick-post__well">
          <label class="forum-quick-post__title">
            <span class="sr-only">{{ t('creator.editor.title') }}</span>
            <input v-model="title" data-testid="quick-post-title" class="ui-focus-ring" :disabled="submitting" :maxlength="FORUM_TITLE_MAX_LENGTH" :placeholder="t('forum.editor.titlePlaceholder')" autocomplete="off">
            <span aria-hidden="true">{{ title.length }}/{{ FORUM_TITLE_MAX_LENGTH }}</span>
          </label>
          <label class="forum-quick-post__body" :class="{ 'forum-quick-post__body--expanded': expanded }">
            <span class="sr-only">{{ t('creator.editor.body') }}</span>
            <textarea
              ref="textarea" v-model="text" data-testid="quick-post-body" class="ui-focus-ring" rows="2" :disabled="submitting" :maxlength="QUICK_POST_TEXT_LIMIT"
              :placeholder="t('forum.quickPost.bodyPlaceholder')" @paste="pasteImages"
              @focus="bodyFocused = true"
              @blur="bodyFocused = false"
              @keydown.enter.ctrl.exact.prevent="!$event.isComposing && publish()"
              @keydown.enter.meta.exact.prevent="!$event.isComposing && publish()"
            />
          </label>
        </div>
      </div>

      <div v-if="images.length" class="forum-quick-post__images" data-testid="quick-post-images">
        <div v-for="image in images" :key="image.id" class="forum-quick-post__image">
          <template v-if="image.state === 'ready'">
            <img :src="image.url" :alt="image.name" width="400" height="300">
            <button type="button" :disabled="busy" :aria-pressed="cover === image.url" :aria-label="t('forum.quickPost.setCover', { name: image.name })" class="forum-quick-post__cover" @click="cover = image.url">
              {{ t(cover === image.url ? 'forum.quickPost.cover' : 'forum.quickPost.useAsCover') }}
            </button>
          </template>
          <div v-else class="forum-quick-post__upload-state">
            <UIcon :name="image.state === 'uploading' ? 'i-lucide-loader-circle' : 'i-lucide-image-off'" class="size-5" :class="{ 'animate-spin motion-reduce:animate-none': image.state === 'uploading' }" aria-hidden="true" />
            <span>{{ image.name }}</span>
            <button v-if="image.state === 'failed'" type="button" :disabled="busy" :title="image.error ?? ''" data-testid="quick-post-image-retry" @click="form.retryImage(image.id)">
              {{ t('common.retry') }}
            </button>
          </div>
          <button type="button" :disabled="busy" :aria-label="t('forum.quickPost.removeImage', { name: image.name })" data-testid="quick-post-image-remove" class="forum-quick-post__remove" @click="form.removeImage(image.id)">
            <UIcon name="i-lucide-x" class="size-4" aria-hidden="true" />
          </button>
          <FormErrorAlert
            :id="`${quickPostErrorId}-image-${image.id}`"
            :message="image.error"
            variant="inline"
            :class="image.error ? 'forum-quick-post__image-error' : undefined"
          />
        </div>
      </div>
      <p v-if="images.length" class="forum-quick-post__hint">
        {{ t('forum.quickPost.imageHint') }}
      </p>
      <FormErrorAlert
        :id="quickPostErrorId"
        :message="activeErrorMessage"
        :announcement-key="errorSequence"
        variant="inline"
        :test-id="error ? 'quick-post-error' : undefined"
        :class="activeErrorMessage ? 'forum-quick-post__error' : undefined"
      />

      <footer class="forum-quick-post__footer">
        <div class="forum-quick-post__tools">
          <UMdMenu
            :items="boardItems" :aria-label="t('forum.editor.board')" test-id="quick-post-board"
            :disabled="busy || boardsPending || !form.postableBoards.value.length"
            trigger-class="min-h-9 max-w-full gap-1.5 rounded-full bg-[var(--md-sys-color-surface-container)] px-3 text-xs font-medium transition-colors hover:bg-[var(--md-sys-color-surface-container-high)]"
            class="forum-quick-post__board" @select="board = $event.key"
          >
            <template #trigger>
              <UIcon name="i-lucide-layout-grid" class="size-3.5 shrink-0 text-[var(--md-sys-color-primary)]" aria-hidden="true" /><span class="truncate">{{ form.selectedBoard.value?.name || t('forum.editor.board') }}</span><UIcon name="i-lucide-chevron-down" class="size-3 shrink-0" aria-hidden="true" />
            </template>
          </UMdMenu>
          <UMdMenu :items="typeItems" :disabled="busy" :aria-label="t('forum.editor.type')" test-id="quick-post-type" trigger-class="min-h-9 gap-1.5 rounded-full bg-[var(--md-sys-color-surface-container)] px-3 text-xs font-medium transition-colors hover:bg-[var(--md-sys-color-surface-container-high)]" @select="type = $event.key === 'QUESTION' ? 'QUESTION' : 'DISCUSSION'">
            <template #trigger>
              <UIcon :name="type === 'QUESTION' ? 'i-lucide-circle-help' : 'i-lucide-message-square'" class="size-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" /><span>{{ t(type === 'QUESTION' ? 'forum.editor.typeQuestion' : 'forum.editor.typeDiscussion') }}</span>
            </template>
          </UMdMenu>
          <input ref="fileInput" type="file" multiple :accept="accept" data-testid="quick-post-image-input" class="sr-only" :disabled="busy" @change="pickFiles">
          <ForumSubjectPicker v-model="topicName" :disabled="busy" />
          <button type="button" :disabled="busy || images.length >= QUICK_POST_IMAGE_LIMIT" data-testid="quick-post-add-images" :title="policy.hint('siteImage')" class="forum-quick-post__tool" @click="fileInput?.click()">
            <UIcon name="i-lucide-image" class="size-3.5 text-[var(--md-sys-color-primary)]" aria-hidden="true" />{{ t('forum.quickPost.images') }}<span v-if="images.length" class="tabular-nums">{{ images.length }}/{{ QUICK_POST_IMAGE_LIMIT }}</span><md-ripple :disabled="busy || images.length >= QUICK_POST_IMAGE_LIMIT" />
          </button>
          <button type="button" :disabled="handoffDisabled" data-testid="quick-post-poll" class="forum-quick-post__tool forum-quick-post__tool--poll" @click="openFullEditor(true)">
            <UIcon name="i-lucide-bar-chart-3" class="size-3.5" aria-hidden="true" />{{ t('forum.quickPost.poll') }}<md-ripple :disabled="handoffDisabled" />
          </button>
          <button type="button" :disabled="handoffDisabled" data-testid="quick-post-full-editor" class="forum-quick-post__tool forum-quick-post__tool--ghost" @click="openFullEditor(false)">
            <UIcon name="i-lucide-maximize-2" class="size-3.5" aria-hidden="true" />{{ t('forum.quickPost.fullEditor') }}<md-ripple :disabled="handoffDisabled" />
          </button>
        </div>
        <div class="forum-quick-post__submit">
          <span v-if="showTextCount" data-testid="quick-post-text-count" class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ text.length }}/{{ QUICK_POST_TEXT_LIMIT }}</span>
          <md-filled-button type="button" data-testid="forum-compose-button" :disabled="busy || boardsPending || !form.boardAllowed.value" @click="publish">
            {{ submitting ? t('forum.editor.submitting') : t('forum.editor.submit') }}
          </md-filled-button>
        </div>
      </footer>
    </form>
    <UnsavedChangesGuard :dirty="dirty" />
  </section>
</template>

<style scoped>
.forum-quick-post { display: flex; align-items: center; gap: 0.75rem; border-radius: var(--md-sys-shape-large); background: var(--md-sys-color-surface-container-low); padding: 0.875rem 1.125rem; color: var(--md-sys-color-on-surface); }
.forum-quick-post__avatar { width: 2.25rem; height: 2.25rem; flex-shrink: 0; }
.forum-quick-post__avatar--composer { margin-top: 0.25rem; }
.forum-quick-post__guest-prompt { position: relative; display: inline-flex; min-width: 0; min-height: 2.625rem; flex: 1; align-items: center; gap: 0.625rem; overflow: hidden; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-surface-container); padding-inline: 1rem; color: var(--md-sys-color-on-surface-variant); font-size: 0.875rem; text-align: left; cursor: pointer; transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized), color var(--ui-duration-fast) var(--md-motion-emphasized); }
.forum-quick-post__guest-prompt:hover { background: var(--md-sys-color-surface-container-high); color: var(--md-sys-color-on-surface); }
.forum-quick-post__form { display: flex; min-width: 0; width: 100%; flex-direction: column; gap: 0.625rem; }
.forum-quick-post__composer { display: flex; align-items: flex-start; gap: 0.75rem; min-width: 0; }
.forum-quick-post__well { min-width: 0; flex: 1; }
.forum-quick-post__title { display: flex; gap: 0.5rem; align-items: center; border-bottom: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 45%, transparent); padding-block: 0.375rem 0.5rem; transition: border-color var(--ui-duration-fast) var(--md-motion-emphasized); }
.forum-quick-post__title:focus-within { border-color: var(--md-sys-color-primary); }
.forum-quick-post__title input { min-width: 0; width: 100%; border-radius: var(--md-sys-shape-small); background: transparent; font-size: 0.875rem; font-weight: 600; }
.forum-quick-post__title input::placeholder { font-weight: 500; color: var(--md-sys-color-on-surface-variant); }
.forum-quick-post__title > span:last-child { flex-shrink: 0; color: var(--md-sys-color-on-surface-variant); font-size: 0.75rem; font-variant-numeric: tabular-nums; }
.forum-quick-post__body { display: block; }
.forum-quick-post__body textarea { display: block; width: 100%; min-height: 2.875rem; resize: vertical; border-radius: var(--md-sys-shape-small); background: transparent; padding-block: 0.5rem 0.25rem; font-size: 0.875rem; line-height: 1.6; transition: min-height var(--ui-duration-standard) var(--md-motion-emphasized); }
.forum-quick-post__body--expanded textarea { min-height: 5.25rem; }
.forum-quick-post__footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; }
.forum-quick-post__tools { display: flex; flex-wrap: wrap; min-width: 0; align-items: center; gap: 0.375rem; }
.forum-quick-post__board { max-width: 13rem; min-width: 0; }
.forum-quick-post__tool { position: relative; display: inline-flex; min-height: 2.25rem; align-items: center; gap: 0.375rem; overflow: hidden; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-surface-container); padding-inline: 0.75rem; font-size: 0.75rem; font-weight: 500; white-space: nowrap; cursor: pointer; transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized), color var(--ui-duration-fast) var(--md-motion-emphasized); }
.forum-quick-post__tool:hover:not(:disabled) { background: var(--md-sys-color-surface-container-high); }
.forum-quick-post__tool--poll { background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); }
.forum-quick-post__tool--poll:hover:not(:disabled) { background: color-mix(in srgb, var(--md-sys-color-secondary-container) 86%, var(--md-sys-color-on-secondary-container)); }
.forum-quick-post__tool--ghost { background: transparent; color: var(--md-sys-color-on-surface-variant); }
.forum-quick-post__tool--ghost:hover:not(:disabled) { background: var(--md-sys-color-surface-container); color: var(--md-sys-color-on-surface); }
.forum-quick-post__submit { display: flex; align-items: center; gap: 0.75rem; margin-left: auto; }
.forum-quick-post__images { display: grid; grid-template-columns: repeat(auto-fill, minmax(6rem, 1fr)); gap: 0.75rem; }
.forum-quick-post__image { position: relative; min-width: 0; }
.forum-quick-post__image > img { width: 100%; height: auto; aspect-ratio: 4 / 3; object-fit: cover; border-radius: var(--md-sys-shape-small); }
.forum-quick-post__cover { width: 100%; min-height: 2rem; border-radius: var(--md-sys-shape-small); padding-inline: 0.25rem; font-size: 0.75rem; color: var(--md-sys-color-on-surface-variant); }
.forum-quick-post__cover[aria-pressed="true"] { color: var(--md-sys-color-primary); font-weight: 600; }
.forum-quick-post__remove { position: absolute; top: 0.25rem; right: 0.25rem; display: grid; width: 1.75rem; height: 1.75rem; place-items: center; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-surface-container-high); }
.forum-quick-post__upload-state { display: flex; min-height: 5rem; flex-direction: column; align-items: center; justify-content: center; gap: 0.25rem; border-radius: var(--md-sys-shape-small); background: var(--md-sys-color-surface-container); padding: 0.5rem; font-size: 0.75rem; overflow-wrap: anywhere; }
.forum-quick-post__error, .forum-quick-post__image-error { margin: 0; color: var(--md-sys-color-error); font-size: 0.75rem; }
.forum-quick-post__hint { margin: 0; color: var(--md-sys-color-on-surface-variant); font-size: 0.75rem; }
.forum-quick-post__result { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; border-radius: var(--md-sys-shape-medium); background: var(--md-sys-color-secondary-container); padding: 0.75rem 0.875rem; color: var(--md-sys-color-on-secondary-container); font-size: 0.75rem; }
.forum-quick-post__result a { margin-left: auto; font-weight: 600; text-decoration: underline; }
.forum-quick-post button:disabled { cursor: not-allowed; opacity: 0.5; }
.forum-quick-post button:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
@media (max-width: 639px) {
  .forum-quick-post { padding: 0.75rem; gap: 0.5rem; border-radius: var(--md-sys-shape-large); }
  .forum-quick-post__avatar--composer { display: none; }
  .forum-quick-post__guest-prompt { font-size: 0.75rem; padding-inline: 0.75rem; }
  .forum-quick-post__board { max-width: 11rem; }
}
@media (prefers-reduced-motion: reduce) {
  .forum-quick-post__guest-prompt,
  .forum-quick-post__well,
  .forum-quick-post__body textarea,
  .forum-quick-post__tool { transition: none; }
}
</style>
