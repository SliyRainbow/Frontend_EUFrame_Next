<script setup lang="ts">
/**
 * 收货地址簿：买家保存下来、下单时可反复选用的收货信息。
 *
 * AccountShell 由父路由 /account 提供，本页只渲染右侧主区。
 *
 * 为什么放在账号中心而不是结算页：地址是账号数据（与钱包、资料同级），
 * 结算页只负责"从已有的里面挑一个"，在那里做完整的增删改会让下单动线变长。
 */
import { computed, onMounted, ref } from 'vue'
import { definePageMeta, useI18n, useRuntimeConfig } from '#imports'
import EmptyState from '../../components/ui/EmptyState.vue'
import ModalDialog from '../../components/ui/ModalDialog.vue'
import { useSeo } from '../../composables/ui/useSeo'
import {
  createAddress,
  deleteAddress,
  fetchMyAddresses,
  markAddressDefault,
  updateAddress
} from '../../features/commerce/api/shippingAddress'
import {
  ADDRESS_DETAIL_MAX_LENGTH,
  POSTAL_CODE_MAX_LENGTH,
  RECEIVER_NAME_MAX_LENGTH,
  RECEIVER_PHONE_MAX_LENGTH,
  REGION_MAX_LENGTH,
  formatAddressLine,
  isAddressInputComplete,
  type ShippingAddress,
  type ShippingAddressInput
} from '../../features/commerce/model/shippingAddress'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

const addresses = ref<ShippingAddress[]>([])
const loaded = ref(false)
const saving = ref(false)
/** 正在处置的地址 id：只禁用那一行的按钮，不让整张列表转成加载态。 */
const busyId = ref<string | null>(null)

const dialogOpen = ref(false)
/** 正在编辑的地址；null 表示新建。 */
const editing = ref<ShippingAddress | null>(null)
const deleting = ref<ShippingAddress | null>(null)

function emptyForm(): ShippingAddressInput {
  return {
    receiverName: '',
    receiverPhone: '',
    province: '',
    city: '',
    district: '',
    detail: '',
    postalCode: '',
    makeDefault: false
  }
}

const form = ref<ShippingAddressInput>(emptyForm())
const formReady = computed(() => isAddressInputComplete(form.value))

/** Material Web 的输入事件取值；与站内其它表单页一致。 */
function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

async function load() {
  addresses.value = await fetchMyAddresses({ apiBase })
  loaded.value = true
}

function openCreate() {
  editing.value = null
  form.value = emptyForm()
  dialogOpen.value = true
}

function openEdit(address: ShippingAddress) {
  editing.value = address
  form.value = {
    receiverName: address.receiverName,
    receiverPhone: address.receiverPhone,
    province: address.province,
    city: address.city,
    district: address.district ?? '',
    detail: address.detail,
    postalCode: address.postalCode ?? '',
    // 编辑已是默认的地址时保持勾选：取消默认要靠把另一条设为默认，
    // 否则买家一编辑就可能把自己的默认地址弄没了（后端也是同一规则）
    makeDefault: address.defaultAddress
  }
  dialogOpen.value = true
}

async function submitForm() {
  if (!formReady.value || saving.value) return
  saving.value = true
  try {
    const payload: ShippingAddressInput = {
      ...form.value,
      district: form.value.district?.trim() || null,
      postalCode: form.value.postalCode?.trim() || null
    }
    if (editing.value) {
      await updateAddress(editing.value.id, payload, { apiBase })
    } else {
      await createAddress(payload, { apiBase })
    }
    dialogOpen.value = false
    // 重拉而不是就地拼：设默认会同时改动另一条地址的标记
    await load()
  } finally {
    saving.value = false
  }
}

async function setDefault(address: ShippingAddress) {
  if (address.defaultAddress || busyId.value) return
  busyId.value = address.id
  try {
    await markAddressDefault(address.id, { apiBase })
    await load()
  } finally {
    busyId.value = null
  }
}

async function confirmDelete() {
  const address = deleting.value
  if (!address) return
  busyId.value = address.id
  try {
    await deleteAddress(address.id, { apiBase })
    deleting.value = null
    await load()
  } finally {
    busyId.value = null
  }
}

onMounted(() => { void load() })

useSeo({
  title: () => t('account.addresses.title'),
  description: () => t('account.addresses.description'),
  robots: 'noindex,nofollow'
})
</script>

<template>
  <section data-testid="account-addresses-page" class="ef-account-panel space-y-5 p-5 sm:p-6">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="sr-only">{{ t('account.addresses.title') }}</h1>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('account.addresses.description') }}
      </p>
      <md-filled-button data-testid="account-addresses-create" @click="openCreate">
        {{ t('account.addresses.create') }}
      </md-filled-button>
    </header>

    <div v-if="!loaded" data-testid="account-addresses-skeleton" class="space-y-3" aria-hidden="true">
      <div v-for="placeholder in 2" :key="placeholder" class="ef-shimmer h-24 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>

    <EmptyState
      v-else-if="addresses.length === 0"
      plain
      icon="i-lucide-map-pin"
      data-testid="account-addresses-empty"
      :message="t('account.addresses.empty')"
    />

    <ul v-else class="space-y-3">
      <li
        v-for="address in addresses"
        :key="address.id"
        :data-testid="`account-address-${address.id}`"
        class="ef-account-subcard flex flex-wrap items-start justify-between gap-4 p-4 transition"
        :class="address.defaultAddress ? 'ring-1 ring-[var(--md-sys-color-primary)]/30' : ''"
      >
        <div class="flex min-w-0 items-start gap-3.5">
          <span
            :class="[
              'grid size-10 shrink-0 place-items-center rounded-xl',
              address.defaultAddress
                ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                : 'bg-[var(--ef-content-card-media)] text-[var(--md-sys-color-on-surface-variant)]'
            ]"
          >
            <UIcon name="i-lucide-map-pin" class="size-5" />
          </span>
          <div class="min-w-0 space-y-1 text-sm">
            <p class="flex flex-wrap items-center gap-2 font-semibold text-[var(--md-sys-color-on-surface)]">
              <span>{{ address.receiverName }}</span>
              <span class="font-mono text-xs font-normal tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ address.receiverPhone }}</span>
              <span
                v-if="address.defaultAddress"
                data-testid="account-address-default-badge"
                class="rounded-full bg-[var(--md-sys-color-primary-container)] px-2.5 py-0.5 text-xs font-semibold text-[var(--md-sys-color-on-primary-container)]"
              >
                {{ t('account.addresses.default') }}
              </span>
            </p>
            <p class="leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">{{ formatAddressLine(address) }}</p>
            <p v-if="address.postalCode" class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('account.addresses.postalCode') }} {{ address.postalCode }}
            </p>
          </div>
        </div>

        <div class="ml-auto flex flex-wrap items-center gap-1">
          <md-text-button
            v-if="!address.defaultAddress"
            :data-testid="`account-address-set-default-${address.id}`"
            :disabled="busyId !== null || undefined"
            @click="setDefault(address)"
          >
            {{ t('account.addresses.setDefault') }}
          </md-text-button>
          <md-text-button :data-testid="`account-address-edit-${address.id}`" @click="openEdit(address)">
            {{ t('account.addresses.edit') }}
          </md-text-button>
          <md-text-button :data-testid="`account-address-delete-${address.id}`" @click="deleting = address">
            {{ t('account.addresses.delete') }}
          </md-text-button>
        </div>
      </li>
    </ul>

    <ModalDialog
      :open="dialogOpen"
      data-testid="account-address-dialog"
      icon="i-lucide-map-pin"
      :title="editing ? t('account.addresses.editTitle') : t('account.addresses.createTitle')"
      max-width="32rem"
      @close="dialogOpen = false"
    >
      <form id="account-address-form" class="space-y-3.5" @submit.prevent="submitForm">
        <div class="grid gap-3 sm:grid-cols-2">
          <div class="ui-dialog-field-group">
            <label class="ui-dialog-field-label" for="addr-receiver-name">
              {{ t('account.addresses.receiverName') }}
            </label>
            <div class="ui-dialog-field ui-dialog-field--with-icon">
              <span class="ui-dialog-field__icon"><UIcon name="i-lucide-user" class="size-4.5" /></span>
              <input
                id="addr-receiver-name"
                data-testid="account-address-receiver-name"
                type="text"
                autocomplete="name"
                required
                :maxlength="RECEIVER_NAME_MAX_LENGTH"
                :placeholder="t('account.addresses.receiverName')"
                :value="form.receiverName"
                class="ui-dialog-field__input"
                @input="form.receiverName = valueFromEvent($event)"
              >
            </div>
          </div>

          <div class="ui-dialog-field-group">
            <label class="ui-dialog-field-label" for="addr-receiver-phone">
              {{ t('account.addresses.receiverPhone') }}
            </label>
            <div class="ui-dialog-field ui-dialog-field--with-icon">
              <span class="ui-dialog-field__icon"><UIcon name="i-lucide-phone" class="size-4.5" /></span>
              <input
                id="addr-receiver-phone"
                data-testid="account-address-receiver-phone"
                type="tel"
                autocomplete="tel"
                required
                :maxlength="RECEIVER_PHONE_MAX_LENGTH"
                :placeholder="t('account.addresses.receiverPhone')"
                :value="form.receiverPhone"
                class="ui-dialog-field__input tabular-nums"
                @input="form.receiverPhone = valueFromEvent($event)"
              >
            </div>
          </div>
        </div>

        <!-- 省/市/区分三项采集：拆开存才能按省统计、对接快递面单；区级可空（直辖市只有两级） -->
        <div class="grid gap-3 sm:grid-cols-3">
          <div class="ui-dialog-field-group">
            <label class="ui-dialog-field-label" for="addr-province">{{ t('account.addresses.province') }}</label>
            <div class="ui-dialog-field">
              <input
                id="addr-province"
                data-testid="account-address-province"
                type="text"
                required
                :maxlength="REGION_MAX_LENGTH"
                :placeholder="t('account.addresses.province')"
                :value="form.province"
                class="ui-dialog-field__input"
                @input="form.province = valueFromEvent($event)"
              >
            </div>
          </div>

          <div class="ui-dialog-field-group">
            <label class="ui-dialog-field-label" for="addr-city">{{ t('account.addresses.city') }}</label>
            <div class="ui-dialog-field">
              <input
                id="addr-city"
                data-testid="account-address-city"
                type="text"
                required
                :maxlength="REGION_MAX_LENGTH"
                :placeholder="t('account.addresses.city')"
                :value="form.city"
                class="ui-dialog-field__input"
                @input="form.city = valueFromEvent($event)"
              >
            </div>
          </div>

          <div class="ui-dialog-field-group">
            <label class="ui-dialog-field-label" for="addr-district">{{ t('account.addresses.district') }}</label>
            <div class="ui-dialog-field">
              <input
                id="addr-district"
                data-testid="account-address-district"
                type="text"
                :maxlength="REGION_MAX_LENGTH"
                :placeholder="t('account.addresses.district')"
                :value="form.district ?? ''"
                class="ui-dialog-field__input"
                @input="form.district = valueFromEvent($event)"
              >
            </div>
          </div>
        </div>

        <div class="ui-dialog-field-group">
          <label class="ui-dialog-field-label" for="addr-detail">{{ t('account.addresses.detail') }}</label>
          <div class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              id="addr-detail"
              data-testid="account-address-detail"
              rows="2"
              required
              :maxlength="ADDRESS_DETAIL_MAX_LENGTH"
              :placeholder="t('account.addresses.detail')"
              :value="form.detail"
              class="ui-dialog-field__input"
              @input="form.detail = valueFromEvent($event)"
            />
          </div>
        </div>

        <div class="ui-dialog-field-group">
          <label class="ui-dialog-field-label" for="addr-postal-code">{{ t('account.addresses.postalCode') }}</label>
          <div class="ui-dialog-field ui-dialog-field--with-icon">
            <span class="ui-dialog-field__icon"><UIcon name="i-lucide-mailbox" class="size-4.5" /></span>
            <input
              id="addr-postal-code"
              data-testid="account-address-postal-code"
              type="text"
              inputmode="numeric"
              autocomplete="postal-code"
              :maxlength="POSTAL_CODE_MAX_LENGTH"
              :placeholder="t('account.addresses.postalCode')"
              :value="form.postalCode ?? ''"
              class="ui-dialog-field__input tabular-nums"
              @input="form.postalCode = valueFromEvent($event)"
            >
          </div>
        </div>

        <label class="flex cursor-pointer items-center gap-2.5 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-2.5 text-sm text-[var(--md-sys-color-on-surface)]">
          <md-checkbox
            data-testid="account-address-make-default"
            :checked="form.makeDefault || undefined"
            @change="form.makeDefault = ($event.target as HTMLInputElement).checked"
          />
          <span>{{ t('account.addresses.setAsDefault') }}</span>
        </label>
      </form>

      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="dialogOpen = false">
          {{ t('common.cancel') }}
        </button>
        <button
          data-testid="account-address-submit"
          type="submit"
          form="account-address-form"
          :disabled="!formReady || saving"
          class="ui-dialog-btn ui-dialog-btn--primary"
        >
          {{ saving ? t('common.saving') : t('common.save') }}
        </button>
      </template>
    </ModalDialog>

    <ModalDialog
      :open="deleting !== null"
      data-testid="account-address-delete-dialog"
      icon="i-lucide-trash-2"
      :title="t('account.addresses.deleteTitle')"
      max-width="24rem"
      @close="deleting = null"
    >
      <p class="m-0 text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('account.addresses.deleteHint') }}
      </p>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="deleting = null">
          {{ t('common.cancel') }}
        </button>
        <button
          type="button"
          data-testid="account-address-delete-confirm"
          :disabled="busyId !== null"
          class="ui-dialog-btn ui-dialog-btn--danger"
          @click="confirmDelete"
        >
          {{ t('account.addresses.delete') }}
        </button>
      </template>
    </ModalDialog>
  </section>
</template>
