<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useContentFeedInvalidation } from '../../../composables/content/useContentFeed'
import { fetchEditorRecommendation, saveEditorRecommendation, type EditorRecommendation } from '../../../features/content/api/editorRecommendation'
import { ApiError } from '../../../services/http'

const props = defineProps<{ article: { id: string; title: string } | null }>()
const emit = defineEmits<{ close: []; saved: [] }>()
const { t } = useI18n()
const key = 'admin.content.editorRecommendation'
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const { sessionKey } = useAuthSession()
const scope = useRequestScope(sessionKey)
const feedback = useFeedback()
const invalidateHeroes = useContentFeedInvalidation(value => value.includes('-hero'))
const detail = ref<EditorRecommendation | null>(null)
const text = ref('')
const shownTitle = ref('')
const loading = ref(false)
const saving = ref(false)
const loadError = ref('')
const conflict = ref(false)

async function load() {
  const target = props.article
  if (!target) return
  const request = scope.begin(true)
  loading.value = true
  loadError.value = ''
  conflict.value = false
  detail.value = null
  try {
    const value = await fetchEditorRecommendation(target.id, { apiBase, signal: request.signal })
    if (!request.current()) return
    detail.value = value
    text.value = value.text
  } catch (error) {
    if (!request.current()) return
    if (error instanceof ApiError) error.silent = true
    loadError.value = error instanceof Error ? error.message : t(`${key}.loadFailed`)
  } finally {
    if (request.current()) loading.value = false
    request.finish()
  }
}

async function save() {
  if (!props.article || !detail.value || loading.value || saving.value || conflict.value || text.value.length > 300) return
  const request = scope.begin(true)
  saving.value = true
  try {
    await saveEditorRecommendation(props.article.id, { text: text.value, version: detail.value.version }, { apiBase, signal: request.signal })
    if (!request.current()) return
    invalidateHeroes()
    feedback.success(t(`${key}.saved`))
    emit('saved')
    emit('close')
  } catch (error) {
    if (!request.current()) return
    if (error instanceof ApiError) { error.silent = true; conflict.value = error.status === 409 }
    feedback.error(error instanceof Error ? error : t(`${key}.saveFailed`))
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

watch(() => props.article?.id, () => {
  scope.invalidate()
  loading.value = false
  saving.value = false
  if (props.article) { shownTitle.value = props.article.title; void load() }
}, { immediate: true })
</script>

<template>
  <ModalDialog :open="article !== null" data-testid="editor-recommendation-dialog" :title="t(`${key}.title`)" icon="i-lucide-message-square-heart" max-width="32rem" @close="!saving && emit('close')">
    <div class="ui-dialog-form">
      <p class="m-0 px-0.5 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ shownTitle }}</p>
      <p class="ui-dialog-lead">{{ t(`${key}.hint`) }}</p>
      <div v-if="loading" class="ef-shimmer h-32 rounded-lg" aria-hidden="true" />
      <LoadErrorState v-else-if="loadError" :message="loadError" compact @retry="load" />
      <template v-else-if="detail">
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t(`${key}.label`) }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="text"
              data-testid="editor-recommendation-text"
              rows="4"
              maxlength="300"
              :disabled="saving"
              :placeholder="t(`${key}.label`)"
              class="ui-dialog-field__input"
            />
          </label>
        </div>
        <div v-if="conflict" class="flex justify-start">
          <button type="button" data-testid="editor-recommendation-reload" class="ui-dialog-btn ui-dialog-btn--tonal" @click="load">{{ t(`${key}.reload`) }}</button>
        </div>
      </template>
    </div>
    <template #actions>
      <button type="button" :disabled="saving" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">{{ t('common.cancel') }}</button>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--primary" data-testid="editor-recommendation-save" :disabled="loading || saving || !detail || conflict || text.length > 300" @click="save">{{ t('common.save') }}</button>
    </template>
  </ModalDialog>
</template>
