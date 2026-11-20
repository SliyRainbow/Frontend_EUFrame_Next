<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import LoadErrorState from '../ui/LoadErrorState.vue'
import { useForumSubjectSearch } from '../../composables/forum/useForumSubjectSearch'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { FORUM_SUBJECT_MAX_LENGTH } from '../../features/forum/model/forum-subject'

const props = withDefaults(defineProps<{ modelValue: string; disabled?: boolean }>(), { disabled: false })
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const { t, n } = useI18n()
const { sessionKey } = useAuthSession()
const open = ref(false)
const query = ref('')
const { items, pending, error, retry } = useForumSubjectSearch(query, open)
const name = computed(() => query.value.trim())
function choose(value: string) {
  if (props.disabled) return
  emit('update:modelValue', value)
  open.value = false
}
function begin() { if (!props.disabled) { query.value = props.modelValue; open.value = true } }
watch(sessionKey, () => { open.value = false; query.value = '' }, { flush: 'sync' })
watch(() => props.disabled, disabled => { if (disabled) open.value = false })
</script>

<template>
  <button type="button" data-testid="forum-subject-picker" class="forum-subject-picker" :disabled="disabled" :aria-label="modelValue ? t('forum.subject.change', { name: modelValue }) : t('forum.subject.choose')" @click="begin">
    <UIcon name="i-lucide-hash" class="size-4 shrink-0" aria-hidden="true" /><span class="truncate">{{ modelValue || t('forum.editor.topicLabel') }}</span>
  </button>
  <ModalDialog :open="open" :title="t('forum.subject.choose')" closable data-testid="forum-subject-dialog" @close="open = false">
    <form class="space-y-3" @submit.prevent="name && choose(name)">
      <label class="block space-y-2 text-sm"><span>{{ t('forum.subject.searchOrCreate') }}</span><input v-model="query" type="text" :maxlength="FORUM_SUBJECT_MAX_LENGTH" data-testid="forum-subject-query" class="w-full rounded-lg bg-[var(--md-sys-color-surface-container-high)] px-3 py-2 outline-none focus:ring-2 focus:ring-[var(--md-sys-color-primary)]" autocomplete="off"></label>
      <LoadErrorState v-if="error" compact :message="error" :pending="pending" @retry="retry" />
      <div v-else-if="pending" class="space-y-2" aria-hidden="true"><div v-for="i in 3" :key="i" class="ef-shimmer h-10 rounded-lg" /></div>
      <ul v-else-if="items.length" class="space-y-1">
        <li v-for="item in items" :key="item.id"><button type="button" class="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-[var(--md-sys-color-surface-container-high)]" :data-testid="`forum-subject-option-${item.id}`" @click="choose(item.name)"><span class="min-w-0 flex-1 break-words"># {{ item.name }}</span><span class="shrink-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('forum.subject.posts', { count: n(item.postCount) }) }}</span></button></li>
      </ul>
      <p v-else class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('forum.subject.noResults') }}</p>
      <p v-if="name" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('forum.subject.creationHint') }}</p>
    </form>
    <template #actions>
      <md-text-button v-if="modelValue" data-testid="forum-subject-clear" @click="choose('')">{{ t('forum.subject.clear') }}</md-text-button>
      <md-filled-button :disabled="!name || disabled" data-testid="forum-subject-confirm" @click="choose(name)">{{ t('forum.subject.useName') }}</md-filled-button>
    </template>
  </ModalDialog>
</template>

<style scoped>
.forum-subject-picker { display: inline-flex; min-height: 2.5rem; max-width: 12rem; align-items: center; gap: 0.375rem; border-radius: var(--md-sys-shape-full); padding-inline: 0.5rem; font-size: 0.75rem; color: var(--md-sys-color-on-surface); }
.forum-subject-picker:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.forum-subject-picker:disabled { opacity: 0.5; cursor: not-allowed; }
</style>
