<script setup lang="ts">
/** 编辑高级通行证套餐；名称按时长确定，标价与上下架复用系统商城表单。 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import ListingFields from './system-shop/ListingFields.vue'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { createPassPlan, updatePassPlan, type PassPlan } from '../../features/content-pass/api/admin'
import { durationLabel } from '../../features/system-shop/presentation/walletPrice'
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

const emit = defineEmits<{ close: []; saved: [plan: PassPlan] }>()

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

function chooseDuration(durationDays: string, event?: Event) {
  if (form.value.durationDays === durationDays) {
    if (event?.currentTarget) (event.currentTarget as EventTarget & { selected?: boolean }).selected = true
    return
  }
  form.value = { ...form.value, durationDays, permanent: false,
    name: t(durationDays === '15' ? 'contentPass.temporaryName' : 'contentPass.premiumName') }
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
    <ListingFields v-model:form="form" :problem="shownProblem" name-readonly test-id-prefix="admin-content-pass-plan">
      <p class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('contentPass.description') }}</p>
      <template #duration>
        <div class="space-y-2">
          <p class="text-sm font-medium">{{ t('admin.systemShop.form.durationDays') }}</p>
          <div class="flex flex-wrap gap-2" role="group" :aria-label="t('admin.systemShop.form.durationDays')">
            <md-filter-chip v-for="duration in ['30', '15']" :key="duration" :data-testid="`admin-content-pass-plan-duration-${duration}`" :label="`${t(duration === '15' ? 'contentPass.temporaryName' : 'contentPass.premiumName')} · ${durationLabel(Number(duration), t)}`" :selected="form.durationDays === duration || undefined" @click="chooseDuration(duration, $event)" />
          </div>
        </div>
      </template>
    </ListingFields>

    <template #actions>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">{{ t('common.cancel') }}</button>
      <button type="button" data-testid="admin-content-pass-plan-save" :disabled="saving" class="ui-dialog-btn ui-dialog-btn--primary" @click="save">
        {{ t('common.save') }}
      </button>
    </template>
  </ModalDialog>
</template>
