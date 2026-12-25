<script setup lang="ts">
/**
 * 直接为规范标签增补同义词对话框：支持输入尚未作为作品标签出现过的新译名、英文名或简称，
 * 服务端自动完成建档、绑定与检索同义词词典更新。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import type { AdminContentTag } from '../../../features/content/model/tag'

const props = defineProps<{
  target: AdminContentTag | null
  submitting: boolean
}>()

const emit = defineEmits<{
  close: []
  confirm: [aliasName: string]
}>()

const { t } = useI18n()
const aliasInput = ref('')

const title = computed(() => props.target
  ? t('admin.contentTags.addAliasDialog.title', { name: props.target.name })
  : '')

const canSubmit = computed(() => {
  const cleaned = aliasInput.value.trim()
  if (!cleaned || !props.target || props.submitting) return false
  return cleaned.toLowerCase() !== props.target.name.trim().toLowerCase()
})

watch(() => props.target?.id, () => {
  aliasInput.value = ''
}, { flush: 'sync' })

function submit() {
  if (!canSubmit.value) return
  emit('confirm', aliasInput.value.trim())
}
</script>

<template>
  <ModalDialog
    :open="target !== null"
    data-testid="admin-tag-add-alias-dialog"
    icon="i-lucide-plus-circle"
    :title="title"
    max-width="30rem"
    @close="!submitting && emit('close')"
  >
    <form v-if="target" class="ui-dialog-form" @submit.prevent="submit">
      <p class="ui-dialog-lead">
        {{ t('admin.contentTags.addAliasDialog.hint', { name: target.name }) }}
      </p>
      <div class="ui-dialog-field">
        <input
          v-model="aliasInput"
          data-testid="admin-tag-add-alias-input"
          type="text"
          maxlength="60"
          :disabled="submitting"
          :aria-label="t('admin.contentTags.addAliasDialog.placeholder')"
          :placeholder="t('admin.contentTags.addAliasDialog.placeholder')"
          class="ui-dialog-field__input"
        >
      </div>
    </form>
    <template #actions>
      <button type="button" :disabled="submitting" class="ui-dialog-btn ui-dialog-btn--text" @click="!submitting && emit('close')">
        {{ t('common.cancel') }}
      </button>
      <button
        type="button"
        data-testid="admin-tag-add-alias-confirm"
        :disabled="!canSubmit"
        class="ui-dialog-btn ui-dialog-btn--primary"
        @click="submit"
      >
        {{ t('admin.contentTags.addAliasDialog.confirm') }}
      </button>
    </template>
  </ModalDialog>
</template>
