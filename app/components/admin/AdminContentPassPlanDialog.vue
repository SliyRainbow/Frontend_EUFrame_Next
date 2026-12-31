<script setup lang="ts">
/** 编辑内容与会员通行证套餐；支持全年龄会员（TEEN）与成人分级（ADULT），支持自定义时长与永久套餐。 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import ListingFields from './wallet-pay/ListingFields.vue'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { createPassPlan, updatePassPlan, type PassPlan } from '../../features/content-pass/api/admin'
import type { PassRating } from '../../features/content-pass/model/contentPass'
import {
  emptyPassPlanForm,
  passPlanDraftOf,
  passPlanFormOf,
  passPlanFormProblem,
  type PassPlanForm
} from '../../features/content-pass/model/planForm'

const props = defineProps<{
  open: boolean
  /** 要改的那一档；null 是新建。 */
  editing: PassPlan | null
}>()

const emit = defineEmits<{ close: [], saved: [plan: PassPlan] }>()

const { t } = useI18n()
const feedback = useFeedback()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined

const form = ref<PassPlanForm>(emptyPassPlanForm())
const saving = ref(false)
/** 点过一次保存才亮出错误：刚打开的空表单不该一片红。 */
const attempted = ref(false)
const { sessionKey } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, props.open, props.editing?.id]))
const writes = useRequestScope(identity)
watch(identity, () => { saving.value = false; attempted.value = false }, { flush: 'sync' })
watch(sessionKey, () => { form.value = emptyPassPlanForm() }, { flush: 'sync' })

watch(() => [props.open, props.editing] as const, ([open, editing]) => {
  if (!open) { form.value = emptyPassPlanForm(); return }
  form.value = editing ? passPlanFormOf(editing) : emptyPassPlanForm()
  attempted.value = false
}, { immediate: true })

const problem = computed(() => passPlanFormProblem(form.value))
const shownProblem = computed(() => (attempted.value ? problem.value : null))

function chooseRating(rating: PassRating, event?: Event) {
  if (form.value.rating === rating) {
    if (event?.currentTarget) (event.currentTarget as EventTarget & { selected?: boolean }).selected = true
    return
  }
  const defaultAdultName = t('contentPass.premiumName')
  const defaultTeenName = t('contentPass.ratings.TEEN.label')
  const shouldSyncDefaultName = !props.editing
    && (form.value.name === defaultAdultName || form.value.name === defaultTeenName || !form.value.name.trim())
  form.value = {
    ...form.value,
    rating,
    name: shouldSyncDefaultName ? (rating === 'TEEN' ? defaultTeenName : defaultAdultName) : form.value.name
  }
}

async function save() {
  attempted.value = true
  if (!props.open || problem.value || saving.value) return
  const request = writes.begin()
  const editing = props.editing
  saving.value = true
  try {
    const draft = passPlanDraftOf(form.value)
    const saved = editing
      ? await updatePassPlan(editing.id, draft, { apiBase, signal: request.signal })
      : await createPassPlan(draft, { apiBase, signal: request.signal })
    if (!request.current()) return
    feedback.success(t(editing ? 'admin.contentPassPlans.updated' : 'admin.contentPassPlans.created'))
    emit('saved', saved)
  } catch {
    // 后端的说法由全局错误钩子提示；对话框留着好改
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}
</script>

<template>
  <ModalDialog
    :open="open"
    :title="editing ? t('admin.contentPassPlans.editTitle') : t('admin.contentPassPlans.createTitle')"
    icon="i-lucide-badge-check"
    max-width="36rem"
    data-testid="admin-content-pass-plan-dialog"
    @close="emit('close')"
  >
    <ListingFields v-model:form="form" :problem="shownProblem" test-id-prefix="admin-content-pass-plan" points-only>
      <div class="space-y-2">
        <span class="ui-dialog-field-label">{{ t('admin.contentPassPlans.form.rating') }}</span>
        <div class="flex flex-wrap gap-2" role="group" :aria-label="t('admin.contentPassPlans.form.rating')">
          <md-filter-chip
            v-for="tier in (['TEEN', 'ADULT'] as const)"
            :key="tier"
            :data-testid="`admin-content-pass-plan-rating-${tier.toLowerCase()}`"
            :label="t(`contentPass.ratings.${tier}.label`)"
            :selected="form.rating === tier || undefined"
            @click="chooseRating(tier, $event)"
          />
        </div>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ form.rating === 'ADULT' ? t('admin.contentPassPlans.form.adultHint') : t('contentPass.ratings.TEEN.hint') }}
        </p>
      </div>
    </ListingFields>

    <template #actions>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
        {{ t('common.cancel') }}
      </button>
      <button type="button" data-testid="admin-content-pass-plan-save" :disabled="saving" class="ui-dialog-btn ui-dialog-btn--primary" @click="save">
        {{ t('common.save') }}
      </button>
    </template>
  </ModalDialog>
</template>
