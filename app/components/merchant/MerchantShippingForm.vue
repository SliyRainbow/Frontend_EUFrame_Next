<script setup lang="ts">
import LoadErrorState from '../ui/LoadErrorState.vue'
/**
 * 店铺设置里的「运费」：用现金付的单收多少元、用积分付的单收多少积分，满多少包邮。
 *
 * <p>按单收、不按件；包邮门槛按满减之后的商品金额判断；都为 0 即包邮（没设过就是包邮）。
 * 改运费不影响已经下的单——运费在开单那一刻就算进了订单。运费是卖价的一部分：
 * 店铺暂停或关闭期间能看不能改，由页面经 readonly 传进来。</p>
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { useFeedback } from '../../composables/ui/useFeedback'
import { ApiError } from '../../services/http'
import { fetchShippingPolicy, saveShippingPolicy } from '../../features/commerce/api/merchant-promotion'
import {
  shippingPolicyFromForm,
  shippingPolicyProblem,
  shippingPolicyToForm,
  type ShippingPolicyForm
} from '../../features/commerce/model/promotion'
import { shippingOfferLabel } from '../../features/commerce/presentation/promotion'

const props = withDefaults(defineProps<{ readonly?: boolean }>(), { readonly: false })

const { t } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const { sessionKey, isAuthenticated } = useAuthSession()
const reads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)
let mounted = false

const emptyForm = (): ShippingPolicyForm => ({ feeAmount: '0', feePoints: '0', freeOverAmount: '', freeOverPoints: '' })
const form = ref<ShippingPolicyForm>(emptyForm())
const loaded = ref(false)
const failed = ref(false)
const saving = ref(false)

const problem = computed(() => shippingPolicyProblem(form.value))
/** 买家在商品页看到的那句话：两种付法都写出来，店主好核对。 */
const preview = computed(() =>
  (problem.value ? null : shippingOfferLabel(shippingPolicyFromForm(form.value), { cash: true, points: true }, t)))

const FIELDS: ReadonlyArray<{ key: keyof ShippingPolicyForm; inputmode: 'decimal' | 'numeric' }> = [
  { key: 'feeAmount', inputmode: 'decimal' },
  { key: 'feePoints', inputmode: 'numeric' },
  { key: 'freeOverAmount', inputmode: 'decimal' },
  { key: 'freeOverPoints', inputmode: 'numeric' }
]

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

async function load() {
  const request = reads.begin(true)
  failed.value = false
  try {
    const result = await fetchShippingPolicy({ apiBase, signal: request.signal })
    if (!request.current()) return
    form.value = shippingPolicyToForm(result)
    loaded.value = true
  } catch (error) {
    // 全局错误钩子已提示；给重试入口，而不是让店主对着一张全 0 的表单以为是包邮
    if (request.current()) failed.value = true
    else if (error instanceof ApiError) error.silent = true
  } finally { request.finish() }
}

async function submit() {
  if (!loaded.value || props.readonly || problem.value || saving.value) return
  const request = writes.begin()
  saving.value = true
  try {
    const result = await saveShippingPolicy(shippingPolicyFromForm(form.value), { apiBase, signal: request.signal })
    if (!request.current()) return
    reads.invalidate()
    form.value = shippingPolicyToForm(result)
    feedback.success(t('merchant.settings.shipping.saved'))
  } catch (error) {
    if (!request.current() && error instanceof ApiError) error.silent = true
    // 后端的说法由全局错误钩子提示；表单内容留着好改
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

watch(sessionKey, () => {
  form.value = emptyForm()
  loaded.value = false
  failed.value = false
  saving.value = false
  if (mounted && isAuthenticated.value) void load()
}, { flush: 'sync' })
onMounted(() => { mounted = true; void load() })
</script>

<template>
  <section
    id="shipping"
    data-testid="merchant-shipping"
    class="space-y-4 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)] p-6"
    aria-labelledby="merchant-shipping-heading"
  >
    <header class="space-y-1">
      <h2 id="merchant-shipping-heading" class="text-base font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ t('merchant.settings.shipping.title') }}
      </h2>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.settings.shipping.hint') }}
      </p>
    </header>

    <LoadErrorState v-if="failed" compact :message="t('merchant.settings.shipping.loadFailed')" retry-test-id="merchant-shipping-retry" @retry="load" />

    <div v-else-if="!loaded" class="ef-shimmer h-32 w-full rounded-[var(--md-sys-shape-medium)]" aria-hidden="true" />

    <form v-else data-testid="merchant-shipping-form" class="space-y-4" @submit.prevent="submit">
      <p v-if="readonly" data-testid="merchant-shipping-readonly" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.settings.shipping.readOnly') }}
      </p>

      <div class="grid gap-4 sm:grid-cols-2">
        <md-outlined-text-field
          v-for="field in FIELDS"
          :key="field.key"
          class="w-full"
          :data-testid="`merchant-shipping-${field.key}`"
          :label="t(`merchant.settings.shipping.${field.key}`)"
          :value="form[field.key]"
          :inputmode="field.inputmode"
          :disabled="readonly || undefined"
          :error="problem === field.key || undefined"
          :error-text="problem === field.key ? t(`merchant.settings.shipping.errors.${field.key}`) : undefined"
          @input="form[field.key] = valueFromEvent($event)"
        />
      </div>

      <p v-if="preview" data-testid="merchant-shipping-preview" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.settings.shipping.preview', { label: preview }) }}
      </p>

      <md-filled-button
        v-if="!readonly"
        data-testid="merchant-shipping-save"
        type="submit"
        :disabled="problem !== null || saving || undefined"
      >
        {{ saving ? t('merchant.settings.shipping.saving') : t('merchant.settings.shipping.save') }}
      </md-filled-button>
    </form>
  </section>
</template>
