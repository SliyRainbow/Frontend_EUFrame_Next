<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import UnsavedChangesGuard from '../../ui/UnsavedChangesGuard.vue'
import ForumHighlightCarousel from '../../forum/ForumHighlightCarousel.vue'
import { useAdminForumHighlights } from '../../../composables/forum/useAdminForumHighlights'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import type { AdminForumTopicItem } from '../../../features/forum/api/forum-admin'

const { t } = useI18n()
const { sessionKey } = useAuthSession()
const form = useAdminForumHighlights()
const { slots, pending, saving, error, saved, conflict, dirty, candidates, searching, searchError } = form
const choosing = ref<number | null>(null)
const keyword = ref('')
const reloadConfirmation = ref(false)
const previews = computed(() => slots.value.filter(slot => slot.topicId && slot.enabled).map(slot => ({
  topicId: slot.topicId!, title: slot.title ?? '', coverImage: slot.coverImage ?? '', boardName: '', recommendation: slot.recommendation
})))
watch(sessionKey, () => { choosing.value = null; keyword.value = ''; reloadConfirmation.value = false }, { flush: 'sync' })
function choose(index: number) { choosing.value = index; keyword.value = ''; void form.search('') }
function select(topic: AdminForumTopicItem) {
  if (choosing.value === null) return
  form.select(choosing.value, topic)
  choosing.value = null
}
function localTime(value: string | null) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
function updateTime(index: number, key: 'startsAt' | 'endsAt', event: Event) {
  const value = valueFromEvent(event)
  slots.value[index]![key] = value ? new Date(value).toISOString() : null
}
function valueFromEvent(event: Event): string { return (event.target as EventTarget & { value?: string }).value ?? '' }
function checkedFromEvent(event: Event): boolean { return (event.target as EventTarget & { checked?: boolean }).checked === true }
function reload() {
  if (dirty.value) reloadConfirmation.value = true
  else void form.load()
}
function confirmReload() { reloadConfirmation.value = false; void form.load() }
</script>

<template>
  <section class="space-y-4 pt-4" data-testid="admin-forum-highlights">
    <p class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('forum.highlight.managementHint') }}</p>
    <LoadErrorState v-if="!slots.length && error" :message="error" :pending="pending" @retry="form.load()" />
    <div v-else-if="!slots.length && pending" class="ef-shimmer h-64 rounded-xl" />
    <template v-else-if="slots.length">
      <div v-if="previews.length" class="space-y-2">
        <h2 class="text-sm font-semibold">{{ t('forum.highlight.preview') }}</h2>
        <ForumHighlightCarousel :items="previews" />
      </div>
      <form class="space-y-3" @submit.prevent="form.save()">
        <fieldset :disabled="saving || pending" class="space-y-3">
          <article v-for="(slot, index) in slots" :key="slot.position" class="space-y-3 rounded-xl bg-[var(--md-sys-color-surface-container-low)] p-4" :data-testid="`highlight-slot-${slot.position}`">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="mr-auto text-sm font-semibold">{{ t('forum.highlight.slot', { number: slot.position }) }}</h3>
              <md-icon-button type="button" :disabled="index === 0 || saving || pending" :aria-label="t('forum.highlight.moveUp')" data-testid="highlight-move-up" @click="form.move(index, -1)"><UIcon name="i-lucide-arrow-up" class="size-4" /></md-icon-button>
              <md-icon-button type="button" :disabled="index === 4 || saving || pending" :aria-label="t('forum.highlight.moveDown')" data-testid="highlight-move-down" @click="form.move(index, 1)"><UIcon name="i-lucide-arrow-down" class="size-4" /></md-icon-button>
              <label class="flex items-center gap-2 text-sm"><md-checkbox :checked="slot.enabled" :disabled="!slot.topicId || saving || pending" :aria-label="t('forum.highlight.enabled')" data-testid="highlight-enabled" @change="slot.enabled = checkedFromEvent($event)" />{{ t('forum.highlight.enabled') }}</label>
            </div>
            <div class="flex flex-wrap items-center gap-3">
              <p class="min-w-0 flex-1 break-words text-sm">{{ slot.title || t('forum.highlight.emptySlot') }}</p>
              <md-outlined-button type="button" :disabled="saving || pending" data-testid="highlight-choose" @click="choose(index)">{{ t('forum.highlight.choose') }}</md-outlined-button>
              <md-text-button v-if="slot.topicId" type="button" :disabled="saving || pending" data-testid="highlight-clear" @click="form.clear(index)">{{ t('forum.highlight.clear') }}</md-text-button>
            </div>
            <p v-if="slot.topicId && !slot.available" class="text-sm text-[var(--md-sys-color-error)]">{{ t('forum.highlight.unavailableNotice') }}</p>
            <template v-if="slot.topicId">
              <md-outlined-text-field :value="slot.recommendation" :label="t('forum.highlight.recommendation')" class="w-full" :disabled="saving || pending" maxlength="160" data-testid="highlight-recommendation" @input="slot.recommendation = valueFromEvent($event)" />
              <div class="grid gap-3 sm:grid-cols-2">
                <md-outlined-text-field type="datetime-local" :label="t('forum.highlight.startsAt')" :supporting-text="t('forum.highlight.startsAtHint')" :value="localTime(slot.startsAt)" class="min-w-0 w-full" :disabled="saving || pending" data-testid="highlight-starts" @input="updateTime(index, 'startsAt', $event)" />
                <md-outlined-text-field type="datetime-local" :label="t('forum.highlight.endsAt')" :supporting-text="t('forum.highlight.endsAtHint')" :value="localTime(slot.endsAt)" class="min-w-0 w-full" :disabled="saving || pending" data-testid="highlight-ends" @input="updateTime(index, 'endsAt', $event)" />
              </div>
            </template>
          </article>
        </fieldset>
        <p v-if="error" role="alert" class="text-sm text-[var(--md-sys-color-error)]">{{ error }}</p>
        <p v-if="saved && !dirty" role="status" class="text-sm">{{ t('forum.highlight.saved') }}</p>
        <div class="flex justify-end gap-2">
          <md-text-button type="button" :disabled="saving || pending" data-testid="highlights-reload" @click="reload">{{ t('forum.highlight.reload') }}</md-text-button>
          <md-filled-button type="button" :disabled="saving || pending || !dirty || conflict" data-testid="highlights-save" @click="form.save()">{{ t(saving ? 'forum.highlight.saving' : 'forum.highlight.save') }}</md-filled-button>
        </div>
      </form>
    </template>
    <ModalDialog :open="choosing !== null" :title="t('forum.highlight.choose')" max-width="42rem" closable :footer="false" @close="choosing = null">
      <form class="mb-4 flex gap-2" @submit.prevent="form.search(keyword)">
        <md-outlined-text-field :value="keyword" :label="t('forum.highlight.search')" class="min-w-0 flex-1" maxlength="120" data-testid="highlight-search" @input="keyword = valueFromEvent($event)" />
        <md-filled-button type="button" :disabled="searching" @click="form.search(keyword)">{{ t('forum.highlight.search') }}</md-filled-button>
      </form>
      <LoadErrorState v-if="searchError" compact :message="searchError" :pending="searching" @retry="form.search(keyword)" />
      <p v-else-if="!searching && !candidates.length" class="text-sm">{{ t('forum.highlight.noResults') }}</p>
      <div v-if="searching" class="ef-shimmer h-28 rounded-xl" />
      <ul v-else class="space-y-2">
        <li v-for="topic in candidates" :key="topic.id"><md-text-button type="button" class="w-full text-left" :disabled="slots.some(slot => slot.topicId === topic.id)" :data-testid="`highlight-candidate-${topic.id}`" @click="select(topic)"><span class="block whitespace-normal py-2"><span class="block font-medium">{{ topic.title }}</span><span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ topic.boardName }}</span></span></md-text-button></li>
      </ul>
    </ModalDialog>
    <ModalDialog :open="reloadConfirmation" :title="t('forum.highlight.reload')" @close="reloadConfirmation = false">
      <p>{{ t('forum.highlight.reloadConfirm') }}</p>
      <template #actions><md-text-button @click="reloadConfirmation = false">{{ t('common.cancel') }}</md-text-button><md-filled-button @click="confirmReload">{{ t('forum.highlight.reload') }}</md-filled-button></template>
    </ModalDialog>
    <UnsavedChangesGuard :dirty="dirty" />
  </section>
</template>
