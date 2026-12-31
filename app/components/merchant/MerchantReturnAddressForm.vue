<script setup lang="ts">
import LoadErrorState from '../ui/LoadErrorState.vue'
/**
 * 店铺设置里的「退货地址」：同意退货退款时，买家照着它把商品寄回。
 *
 * <p>自己取、自己存（GET 预填，PUT 整份替换），店铺设置页只管把它摆上。没设地址时说清后果——
 * 店主同意退货退款会被后端拒绝（买家不知道寄到哪）。改地址不影响已经同意的售后：
 * 售后单里存的是同意那一刻的快照。</p>
 *
 * <p>能不能改看工作台的 canFulfilOrders（被暂停的店仍要处理售后，所以照样能改；关闭的店只读），
 * 由页面通过 readonly 传进来。</p>
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { useFeedback } from '../../composables/ui/useFeedback'
import { ApiError } from '../../services/http'
import { fetchReturnAddress, saveReturnAddress } from '../../features/commerce/api/merchantAfterSale'
import {
  ADDRESS_DETAIL_MAX_LENGTH,
  POSTAL_CODE_MAX_LENGTH,
  RECEIVER_NAME_MAX_LENGTH,
  RECEIVER_PHONE_MAX_LENGTH,
  REGION_MAX_LENGTH,
  isReturnAddressComplete,
  normalizeReturnAddress,
  type ReturnAddress
} from '../../features/commerce/model/returnAddress'
import { textOf } from '../../utils/controlValue'

const props = withDefaults(defineProps<{ readonly?: boolean }>(), { readonly: false })
const emit = defineEmits<{ 'dirty-change': [dirty: boolean] }>()

const { t } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const { sessionKey, isAuthenticated } = useAuthSession()
const reads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)
let mounted = false

type AddressForm = { [K in keyof ReturnAddress]: string }

function emptyForm(): AddressForm {
  return { receiverName: '', receiverPhone: '', province: '', city: '', district: '', detail: '', postalCode: '' }
}

function toForm(address: ReturnAddress): AddressForm {
  return { ...address, district: address.district ?? '', postalCode: address.postalCode ?? '' }
}

const form = ref<AddressForm>(emptyForm())
const initialForm = ref<AddressForm>(emptyForm())
/** 服务端有没有这份地址：没有时提示后果。 */
const saved = ref(false)
const loaded = ref(false)
const loading = ref(false)
const failed = ref(false)
const saving = ref(false)

const ready = computed(() => isReturnAddressComplete(form.value))

/** 字段的顺序、长度上限与是否必填，与后端 ReturnAddressRequest 一一对应。 */
const FIELDS: ReadonlyArray<{ key: keyof AddressForm, max: number, required: boolean, wide?: boolean }> = [
  { key: 'receiverName', max: RECEIVER_NAME_MAX_LENGTH, required: true },
  { key: 'receiverPhone', max: RECEIVER_PHONE_MAX_LENGTH, required: true },
  { key: 'province', max: REGION_MAX_LENGTH, required: true },
  { key: 'city', max: REGION_MAX_LENGTH, required: true },
  { key: 'district', max: REGION_MAX_LENGTH, required: false },
  { key: 'postalCode', max: POSTAL_CODE_MAX_LENGTH, required: false },
  { key: 'detail', max: ADDRESS_DETAIL_MAX_LENGTH, required: true, wide: true }
]

const dirty = computed(() =>
  loaded.value
  && !props.readonly
  && !saving.value
  && FIELDS.some(({ key }) => form.value[key] !== initialForm.value[key])
)

watch(dirty, value => emit('dirty-change', value), { immediate: true })
defineExpose({ dirty })

async function load() {
  const request = reads.begin(true)
  loading.value = true
  failed.value = false
  try {
    const address = await fetchReturnAddress({ apiBase, signal: request.signal })
    if (!request.current()) return
    const next = address ? toForm(address) : emptyForm()
    form.value = next
    initialForm.value = { ...next }
    saved.value = address !== null
    loaded.value = true
  } catch (error) {
    // 全局错误钩子已提示；给一个重试入口，而不是让店主对着一张空表单以为还没设
    if (request.current()) failed.value = true
    else if (error instanceof ApiError) error.silent = true
  } finally {
    if (request.current()) loading.value = false
    request.finish()
  }
}

async function submit() {
  if (!loaded.value || props.readonly || !ready.value || saving.value) return
  const request = writes.begin()
  saving.value = true
  try {
    const stored = await saveReturnAddress(normalizeReturnAddress(form.value), { apiBase, signal: request.signal })
    if (!request.current()) return
    reads.invalidate()
    const next = toForm(stored)
    form.value = next
    initialForm.value = { ...next }
    saved.value = true
    feedback.success(t('merchant.settings.returnAddress.saved'))
  } catch (error) {
    if (!request.current() && error instanceof ApiError) error.silent = true
    // 后端的说法（电话格式不对之类）由全局错误钩子提示；表单内容留着好改
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

watch(sessionKey, () => {
  form.value = emptyForm()
  initialForm.value = emptyForm()
  saved.value = false
  loaded.value = false
  loading.value = false
  failed.value = false
  saving.value = false
  if (mounted && isAuthenticated.value) void load()
}, { flush: 'sync' })
onMounted(() => { mounted = true; void load() })
</script>

<template>
  <section
    id="return-address"
    data-testid="merchant-return-address"
    class="space-y-4 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-6"
    aria-labelledby="merchant-return-address-heading"
  >
    <header class="space-y-1">
      <h2 id="merchant-return-address-heading" class="text-base font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ t('merchant.settings.returnAddress.title') }}
      </h2>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.settings.returnAddress.hint') }}
      </p>
    </header>

    <LoadErrorState v-if="failed" compact :pending="loading" :message="t('merchant.settings.returnAddress.loadFailed')" retry-test-id="merchant-return-address-retry" @retry="load" />

    <div v-else-if="!loaded" class="ef-shimmer h-40 w-full rounded-[var(--md-sys-shape-medium)]" aria-hidden="true" />

    <form v-else data-testid="merchant-return-address-form" class="space-y-4" @submit.prevent="submit">
      <p
        v-if="!saved"
        data-testid="merchant-return-address-empty"
        class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-custom-color-warning-container)] px-4 py-3 text-sm text-[var(--md-custom-color-on-warning-container)]"
      >
        {{ t('merchant.settings.returnAddress.empty') }}
      </p>
      <p
        v-if="readonly"
        data-testid="merchant-return-address-readonly"
        class="text-sm text-[var(--md-sys-color-on-surface-variant)]"
      >
        {{ t('merchant.settings.returnAddress.readOnly') }}
      </p>

      <div class="grid gap-4 sm:grid-cols-2">
        <md-outlined-text-field
          v-for="field in FIELDS"
          :key="field.key"
          :class="['w-full', field.wide && 'sm:col-span-2']"
          :data-testid="`merchant-return-address-${field.key}`"
          :label="t(`merchant.settings.returnAddress.${field.key}`)"
          :value="form[field.key]"
          :maxlength="field.max"
          :required="field.required || undefined"
          :disabled="readonly || undefined"
          @input="form[field.key] = textOf($event)"
        />
      </div>

      <md-filled-button
        v-if="!readonly"
        data-testid="merchant-return-address-save"
        type="submit"
        :disabled="!ready || saving || undefined"
      >
        {{ saving ? t('merchant.settings.returnAddress.saving') : t('merchant.settings.returnAddress.save') }}
      </md-filled-button>
    </form>
  </section>
</template>
