<script setup lang="ts">
/**
 * 社区论坛 · 新建 `#话题` 与重命名词条对话框：
 * - 新建模式允许同时勾选「设为置顶推荐话题」，实现 0 帖活动话题冷启动曝光；
 * - 自动剥离用户手输的前导 `#` 号并实时校验 24 字上限。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import { FORUM_SUBJECT_MAX_LENGTH } from '../../../features/forum/model/subject'
import type { AdminForumTagItem } from '../../../features/forum/api/admin'

const props = defineProps<{
  mode: 'create' | 'rename' | null
  target: AdminForumTagItem | null
  submitting: boolean
}>()

const emit = defineEmits<{
  close: []
  confirm: [payload: { name: string, pinned: boolean }]
}>()

const { t } = useI18n()
const nameInput = ref('')
const pinnedInput = ref(true)

const cleanedName = computed(() => nameInput.value.trim().replace(/^#+/, '').trim())

const dialogTitle = computed(() => {
  if (props.mode === 'create') return t('admin.forum.tags.form.createTitle')
  if (props.mode === 'rename' && props.target) {
    return t(
      props.target.kind === 'TOPIC'
        ? 'admin.forum.tags.form.renameTopicTitle'
        : 'admin.forum.tags.form.renameTagTitle',
      { name: props.target.name }
    )
  }
  return ''
})

const canSubmit = computed(() => {
  if (!props.mode || props.submitting) return false
  if (!cleanedName.value || cleanedName.value.length > FORUM_SUBJECT_MAX_LENGTH) return false
  if (props.mode === 'rename' && props.target) {
    return cleanedName.value !== props.target.name
  }
  return true
})

watch(() => [props.mode, props.target?.id] as const, ([mode]) => {
  if (mode === 'rename' && props.target) {
    nameInput.value = props.target.name
    pinnedInput.value = props.target.pinned
  } else {
    nameInput.value = ''
    pinnedInput.value = true
  }
}, { flush: 'sync' })

function selectedOf(event: Event): boolean {
  return (event.target as EventTarget & { selected?: boolean }).selected ?? false
}

function submit() {
  if (!canSubmit.value) return
  emit('confirm', {
    name: cleanedName.value,
    pinned: props.mode === 'create' ? pinnedInput.value : Boolean(props.target?.pinned)
  })
}
</script>

<template>
  <ModalDialog
    :open="mode !== null"
    data-testid="admin-forum-tag-form-dialog"
    :icon="mode === 'create' ? 'i-lucide-hash' : 'i-lucide-pencil'"
    :title="dialogTitle"
    max-width="30rem"
    @close="!submitting && emit('close')"
  >
    <form v-if="mode" class="ui-dialog-form" @submit.prevent="submit">
      <p class="ui-dialog-lead">
        {{ mode === 'create' ? t('admin.forum.tags.form.createHint') : t('admin.forum.tags.form.renameHint') }}
      </p>

      <div class="ui-dialog-field-group">
        <span class="ui-dialog-field-label">{{ t('admin.forum.tags.form.nameLabel') }}</span>
        <label class="ui-dialog-field">
          <UIcon name="i-lucide-hash" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" aria-hidden="true" />
          <input
            v-model="nameInput"
            data-testid="admin-forum-tag-name-input"
            type="text"
            :maxlength="FORUM_SUBJECT_MAX_LENGTH + 2"
            :disabled="submitting"
            :aria-label="t('admin.forum.tags.form.nameLabel')"
            :placeholder="t('admin.forum.tags.form.namePlaceholder')"
            class="ui-dialog-field__input"
          >
          <span class="shrink-0 font-mono text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true">
            {{ cleanedName.length }}/{{ FORUM_SUBJECT_MAX_LENGTH }}
          </span>
        </label>
      </div>

      <label
        v-if="mode === 'create'"
        data-testid="admin-forum-tag-pin-toggle"
        class="forum-tag-pin-option"
      >
        <span class="min-w-0 flex-1">
          <span class="block text-sm font-medium text-[var(--md-sys-color-on-surface)]">
            {{ t('admin.forum.tags.form.pinnedLabel') }}
          </span>
          <span class="mt-0.5 block text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('admin.forum.tags.form.pinnedHint') }}
          </span>
        </span>
        <md-switch
          data-testid="admin-forum-tag-pin-switch"
          :selected="pinnedInput || undefined"
          :disabled="submitting || undefined"
          :aria-label="t('admin.forum.tags.form.pinnedLabel')"
          @change="pinnedInput = selectedOf($event)"
        />
      </label>
    </form>

    <template #actions>
      <button
        type="button"
        :disabled="submitting"
        class="ui-dialog-btn ui-dialog-btn--text"
        @click="!submitting && emit('close')"
      >
        {{ t('common.cancel') }}
      </button>
      <button
        type="button"
        data-testid="admin-forum-tag-form-confirm"
        :disabled="!canSubmit"
        class="ui-dialog-btn ui-dialog-btn--primary"
        @click="submit"
      >
        {{ mode === 'create' ? t('admin.forum.tags.form.confirmCreate') : t('admin.forum.tags.form.confirmRename') }}
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped>
.forum-tag-pin-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.875rem;
  border-radius: var(--md-sys-shape-medium);
  background: var(--md-sys-color-surface-container-low);
  padding: 0.75rem 0.875rem;
  cursor: pointer;
  transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized);
}

.forum-tag-pin-option:hover {
  background: var(--md-sys-color-surface-container);
}
</style>
