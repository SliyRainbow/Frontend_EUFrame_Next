<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import LoadErrorState from '../ui/LoadErrorState.vue'
import { useForumSubjectSearch } from '../../composables/forum/useForumSubjectSearch'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { FORUM_SUBJECT_MAX_LENGTH } from '../../features/forum/model/subject'

const props = withDefaults(defineProps<{ modelValue: string, disabled?: boolean }>(), { disabled: false })
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const { t, n } = useI18n()
const { sessionKey } = useAuthSession()
const open = ref(false)
const query = ref('')
const queryInput = ref<HTMLInputElement | null>(null)
const { items, pending, error, retry } = useForumSubjectSearch(query, open)
const name = computed(() => query.value.trim())
function isSelected(itemName: string) {
  return Boolean(name.value ? itemName === name.value : props.modelValue && itemName === props.modelValue)
}
function choose(value: string) {
  if (props.disabled) return
  emit('update:modelValue', value)
  open.value = false
}
async function begin() {
  if (props.disabled) return
  query.value = props.modelValue
  open.value = true
  await nextTick()
  queryInput.value?.focus({ preventScroll: true })
}
watch(sessionKey, () => { open.value = false; query.value = '' }, { flush: 'sync' })
watch(() => props.disabled, (disabled) => { if (disabled) open.value = false })
</script>

<template>
  <slot name="trigger" :open="begin">
    <button
      type="button"
      data-testid="forum-subject-picker"
      class="forum-subject-picker"
      :class="{ 'forum-subject-picker--selected': Boolean(modelValue) }"
      :disabled="disabled"
      :aria-label="modelValue ? t('forum.subject.change', { name: modelValue }) : t('forum.subject.choose')"
      @click="begin"
    >
      <UIcon name="i-lucide-hash" class="size-3.5 shrink-0 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
      <span class="truncate">{{ modelValue || t('forum.editor.topicLabel') }}</span>
      <md-ripple :disabled="disabled" />
    </button>
  </slot>
  <ModalDialog :open="open" icon="i-lucide-hash" :title="t('forum.subject.choose')" closable data-testid="forum-subject-dialog" @close="open = false">
    <form class="ui-dialog-form" @submit.prevent="name && choose(name)">
      <div class="ui-dialog-field-group">
        <span class="ui-dialog-field-label">{{ t('forum.subject.searchOrCreate') }}</span>
        <label class="ui-dialog-field">
          <UIcon name="i-lucide-search" class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
          <input
            ref="queryInput"
            v-model="query"
            type="text"
            :maxlength="FORUM_SUBJECT_MAX_LENGTH"
            :placeholder="t('forum.subject.search')"
            data-testid="forum-subject-query"
            autocomplete="off"
            class="ui-dialog-field__input"
            :aria-label="t('forum.subject.searchOrCreate')"
          >
          <span class="forum-subject-dialog__counter" aria-hidden="true">{{ query.length }}/{{ FORUM_SUBJECT_MAX_LENGTH }}</span>
        </label>
      </div>
      <LoadErrorState v-if="error" compact :message="error" :pending="pending" @retry="retry" />
      <div v-else-if="pending" class="forum-subject-dialog__list" aria-hidden="true">
        <div v-for="i in 3" :key="i" class="ef-shimmer h-11 rounded-[var(--md-sys-shape-medium)]" />
      </div>
      <ul v-else-if="items.length" class="forum-subject-dialog__list">
        <li v-for="item in items" :key="item.id">
          <button
            type="button"
            class="forum-subject-dialog__option"
            :class="{ 'forum-subject-dialog__option--selected': isSelected(item.name) }"
            :data-testid="`forum-subject-option-${item.id}`"
            @click="choose(item.name)"
          >
            <span class="forum-subject-dialog__badge" aria-hidden="true">#</span>
            <span class="min-w-0 flex-1 break-words font-medium"><span class="sr-only"># </span>{{ item.name }}</span>
            <span v-if="item.pinned" class="forum-subject-dialog__pinned">{{ t('forum.subject.pinned') }}</span>
            <span class="forum-subject-dialog__count">{{ t('forum.subject.posts', { count: n(item.postCount) }) }}</span>
            <UIcon v-if="isSelected(item.name)" name="i-lucide-check" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
            <md-ripple />
          </button>
        </li>
      </ul>
      <p v-else class="forum-subject-dialog__empty">
        {{ t('forum.subject.noResults') }}
      </p>
      <p v-if="name" class="forum-subject-dialog__hint">
        {{ t('forum.subject.creationHint') }}
      </p>
    </form>
    <template #actions>
      <button v-if="modelValue" type="button" data-testid="forum-subject-clear" class="ui-dialog-btn ui-dialog-btn--text" @click="choose('')">
        {{ t('forum.subject.clear') }}
      </button>
      <button type="button" :disabled="!name || disabled" data-testid="forum-subject-confirm" class="ui-dialog-btn ui-dialog-btn--primary" @click="choose(name)">
        {{ t('forum.subject.useName') }}
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped>
.forum-subject-picker {
  position: relative;
  display: inline-flex;
  min-height: 2.25rem;
  max-width: 12rem;
  align-items: center;
  gap: 0.375rem;
  overflow: hidden;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-surface-container);
  padding-inline: 0.75rem;
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--md-sys-color-on-surface);
  cursor: pointer;
  transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized), color var(--ui-duration-fast) var(--md-motion-emphasized);
}
.forum-subject-picker:hover:not(:disabled) { background: var(--md-sys-color-surface-container-high); }
.forum-subject-picker--selected { background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); font-weight: 600; }
.forum-subject-picker--selected:hover:not(:disabled) { background: var(--md-sys-color-surface-container-highest); }
@supports (color: color-mix(in srgb, black, white)) {
  .forum-subject-picker--selected:hover:not(:disabled) { background: color-mix(in srgb, var(--md-sys-color-primary) 12%, var(--md-sys-color-secondary-container)); }
}
.forum-subject-picker:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.forum-subject-picker:disabled { opacity: 0.5; cursor: not-allowed; }

.forum-subject-dialog__counter { flex-shrink: 0; color: var(--md-sys-color-on-surface-variant); font-size: 0.75rem; font-variant-numeric: tabular-nums; }

.forum-subject-dialog__list { display: grid; gap: 0.375rem; max-height: 15rem; overflow-y: auto; }
.forum-subject-dialog__option {
  position: relative;
  display: flex;
  min-height: 2.875rem;
  width: 100%;
  align-items: center;
  gap: 0.625rem;
  overflow: hidden;
  border-radius: var(--md-sys-shape-medium);
  background: var(--md-sys-color-surface-container-lowest);
  padding: 0.5rem 0.75rem;
  text-align: left;
  font-size: 0.875rem;
  color: var(--md-sys-color-on-surface);
  cursor: pointer;
  transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized), color var(--ui-duration-fast) var(--md-motion-emphasized);
}
:global(.dark) .forum-subject-dialog__option { background: var(--md-sys-color-surface); }
.forum-subject-dialog__option:hover { background: var(--md-sys-color-surface-container-lowest); filter: brightness(0.97); }
:global(.dark) .forum-subject-dialog__option:hover { background: var(--md-sys-color-surface-container); filter: none; }
.forum-subject-dialog__option--selected,
.forum-subject-dialog__option--selected:hover,
:global(.dark) .forum-subject-dialog__option--selected,
:global(.dark) .forum-subject-dialog__option--selected:hover {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  filter: none;
}
.forum-subject-dialog__option:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: -2px; }
.forum-subject-dialog__badge {
  display: grid;
  width: 1.625rem;
  height: 1.625rem;
  flex-shrink: 0;
  place-items: center;
  border-radius: var(--md-sys-shape-small);
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  font-size: 0.8125rem;
  font-weight: 700;
}
.forum-subject-dialog__option--selected .forum-subject-dialog__badge {
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
}
.forum-subject-dialog__pinned { flex-shrink: 0; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-primary-container); padding: 0.0625rem 0.5rem; color: var(--md-sys-color-on-primary-container); font-size: 0.6875rem; font-weight: 600; line-height: 1.4; }
.forum-subject-dialog__count { flex-shrink: 0; color: var(--md-sys-color-on-surface-variant); font-size: 0.75rem; font-variant-numeric: tabular-nums; }
.forum-subject-dialog__option--selected .forum-subject-dialog__count { color: inherit; opacity: 0.85; }
.forum-subject-dialog__empty { border-radius: var(--md-sys-shape-medium); background: var(--md-sys-color-surface-container); padding: 0.875rem; text-align: center; font-size: 0.8125rem; color: var(--md-sys-color-on-surface-variant); }
.forum-subject-dialog__hint { font-size: 0.75rem; line-height: 1.5; color: var(--md-sys-color-on-surface-variant); }
@media (prefers-reduced-motion: reduce) {
  .forum-subject-picker,
  .forum-subject-dialog__option { transition: none; }
}
</style>
