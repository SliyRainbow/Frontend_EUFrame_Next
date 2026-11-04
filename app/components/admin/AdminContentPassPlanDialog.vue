<script setup lang="ts">
/**
 * 新建或编辑一档内容通行证套餐：分级，加上系统商城共用的名称、标价、时长、上下架与排序（ListingFields）。
 *
 * 改价、改时长、改分级都不影响已经卖出的：买家的分级与到期时间在购买时就算定了。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import ListingFields from './system-shop/ListingFields.vue'
import { useFeedback } from '../../composables/ui/useFeedback'
import { createPassPlan, updatePassPlan, type PassPlan } from '../../features/content-pass/api/content-pass-admin'
import { PASS_RATINGS, type PassRating } from '../../features/content-pass/model/content-pass'
import {
  emptyPassPlanForm,
  passPlanDraftOf,
  passPlanFormOf,
  passPlanFormProblem,
  type PassPlanForm
} from '../../features/content-pass/model/plan-form'
import { ratingHint, ratingLabel } from '../../features/content-pass/presentation/content-pass'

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

watch(() => [props.open, props.editing] as const, ([open, editing]) => {
  if (!open) return
  form.value = editing ? passPlanFormOf(editing) : emptyPassPlanForm()
  attempted.value = false
}, { immediate: true })

const problem = computed(() => passPlanFormProblem(form.value))
const shownProblem = computed(() => (attempted.value ? problem.value : null))

function chooseRating(rating: PassRating) {
  form.value = { ...form.value, rating }
}

async function save() {
  attempted.value = true
  if (problem.value || saving.value) return
  saving.value = true
  try {
    const draft = passPlanDraftOf(form.value)
    const saved = props.editing
      ? await updatePassPlan(props.editing.id, draft, { apiBase })
      : await createPassPlan(draft, { apiBase })
    feedback.success(t(props.editing ? 'admin.contentPassPlans.updated' : 'admin.contentPassPlans.created'))
    emit('saved', saved)
  } catch {
    // 后端的说法由全局错误钩子提示；对话框留着好改
  } finally {
    saving.value = false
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
    <ListingFields v-model:form="form" :problem="shownProblem" test-id-prefix="admin-content-pass-plan">
      <div class="space-y-2">
        <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ t('admin.contentPassPlans.form.rating') }}</p>
        <div class="flex flex-wrap gap-2">
          <md-filter-chip
            v-for="rating in PASS_RATINGS"
            :key="rating"
            :data-testid="`admin-content-pass-plan-rating-${rating.toLowerCase()}`"
            :label="ratingLabel(rating, t)"
            :selected="form.rating === rating || undefined"
            @click="chooseRating(rating)"
          />
        </div>
        <p class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">{{ ratingHint(form.rating, t) }}</p>
        <p
          v-if="form.rating !== 'TEEN'"
          data-testid="admin-content-pass-plan-adult-hint"
          class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]"
        >{{ t('admin.contentPassPlans.form.adultHint') }}</p>
      </div>
    </ListingFields>

    <template #actions>
      <md-text-button @click="emit('close')">{{ t('common.cancel') }}</md-text-button>
      <md-filled-button data-testid="admin-content-pass-plan-save" :disabled="saving || undefined" @click="save">
        {{ t('common.save') }}
      </md-filled-button>
    </template>
  </ModalDialog>
</template>
