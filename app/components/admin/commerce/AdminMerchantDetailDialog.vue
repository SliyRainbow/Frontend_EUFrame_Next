<script setup lang="ts">
/**
 * 店铺详情：这家店的钱与处置记录。店铺管理里点「详情」，或地址栏带 `?id=` 打开
 * （提现打款台的店铺名就是这样链过来的，所以这家店不一定在当前列表页里——不在就自己取）。
 *
 * <p>三样东西各取各的、各自报错：店铺本身（列表里有就不取）、资金、处置记录。资金取不到只在资金区说明，
 * 处置记录照常显示，反过来也一样——不弹全局错误，也不拖累别的区。</p>
 *
 * <p>资金与店主看到的结算概况同一口径：可提现 = 累计结算所得 − 提现中 − 已提现。
 * 提现在提现打款台办，这里只给一个入口（打款台的列表不按店铺筛，所以只链到页面）。</p>
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import AdminCommerceStatus from './AdminCommerceStatus.vue'
import MerchantAvatar from '../../commerce/MerchantAvatar.vue'
import { ApiError } from '../../../services/http'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import {
  fetchAdminMerchant,
  fetchMerchantEvents,
  fetchMerchantFunds
} from '../../../features/commerce/api/merchantAdmin'
import type { AdminMerchant, MerchantEvent, MerchantTier } from '../../../features/commerce/model/merchantAdmin'
import type { MerchantFunds } from '../../../features/commerce/model/settlement'
import { formatOrderTime } from '../../../features/commerce/presentation/order'
import { useMoneyFormatter } from '../../../composables/commerce/useMoneyFormatter'

const props = withDefaults(defineProps<{
  /** 要看的店铺；null 即关闭。 */
  merchantId: string | null
  /** 列表里已有的这家店；没有（从地址栏打开）时自己取。 */
  merchant?: AdminMerchant | null
  /** 处置记录里把分级代码翻成名字。 */
  tiers?: MerchantTier[]
}>(), {
  merchant: null,
  tiers: () => []
})

const emit = defineEmits<{ close: [] }>()

const PAGE = 'admin.merchants'

const { t, locale } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

const shop = ref<AdminMerchant | null>(null)
const shopFailed = ref(false)
const funds = ref<MerchantFunds | null>(null)
const fundsPending = ref(false)
const fundsFailed = ref(false)
const events = ref<MerchantEvent[]>([])
const eventsPending = ref(false)
const eventsFailed = ref(false)
const { sessionKey } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, props.merchantId]))
const shopReads = useRequestScope(identity)
const fundReads = useRequestScope(identity)
const eventReads = useRequestScope(identity)

const tierByCode = computed(() => new Map(props.tiers.map(tier => [tier.code, tier])))

const title = computed(() => {
  if (shop.value) return t(`${PAGE}.detail.title`, { name: shop.value.displayName })
  return props.merchantId ? t(`${PAGE}.detail.loadingTitle`, { id: props.merchantId }) : ''
})

function clear() {
  shop.value = null
  shopFailed.value = false
  funds.value = null
  fundsPending.value = false
  fundsFailed.value = false
  events.value = []
  eventsPending.value = false
  eventsFailed.value = false
}
watch(sessionKey, clear, { flush: 'sync' })
watch(() => props.merchantId, (id) => {
  clear()
  shop.value = props.merchant?.id === id ? props.merchant : null
  if (!id) return
  if (!shop.value) void loadShop(id)
  void loadFunds(id)
  void loadEvents(id)
}, { immediate: true })

/** 各区自己说明失败，不弹全局错误。 */
function quiet(error: unknown) {
  if (error instanceof ApiError) error.silent = true
}

async function loadShop(id: string) {
  const request = shopReads.begin(true)
  shopFailed.value = false
  try {
    const result = await fetchAdminMerchant(id, { apiBase, signal: request.signal })
    if (request.current()) shop.value = result
  } catch (error) {
    quiet(error)
    if (request.current()) shopFailed.value = true
  } finally { request.finish() }
}

async function loadFunds(id: string) {
  const request = fundReads.begin(true)
  fundsPending.value = true
  fundsFailed.value = false
  try {
    const result = await fetchMerchantFunds(id, { apiBase, signal: request.signal })
    if (request.current()) funds.value = result
  } catch (error) {
    quiet(error)
    if (request.current()) fundsFailed.value = true
  } finally {
    if (request.current()) fundsPending.value = false
    request.finish()
  }
}

async function loadEvents(id: string) {
  const request = eventReads.begin(true)
  eventsPending.value = true
  eventsFailed.value = false
  try {
    const result = await fetchMerchantEvents(id, { apiBase, signal: request.signal })
    if (request.current()) events.value = result
  } catch (error) {
    quiet(error)
    if (request.current()) eventsFailed.value = true
  } finally {
    if (request.current()) eventsPending.value = false
    request.finish()
  }
}

const money = useMoneyFormatter()

function points(value: number): string {
  return t('admin.commerce.points', { points: value })
}

/** 处置前后的值：改状态的是状态名，调整分级的是分级代码——各自翻成人看得懂的。 */
function eventValue(event: MerchantEvent, value: string): string {
  if (event.action === 'CHANGE_TIER') return tierByCode.value.get(value)?.displayName ?? value
  const key = `admin.commerce.merchantStatus.${value}`
  const text = t(key)
  return text === key ? value : text
}

function time(iso: string | null): string {
  return formatOrderTime(iso, locale.value)
}
</script>

<template>
  <ModalDialog
    :open="merchantId !== null"
    :title="title"
    icon="i-lucide-building-2"
    max-width="40rem"
    data-testid="admin-merchant-detail"
    @close="emit('close')"
  >
    <div class="space-y-5 text-sm">
      <!-- 是哪家店、现在什么状态：从打款台链过来时这家店不一定在列表里 -->
      <section v-if="shop" class="flex items-center gap-3" data-testid="admin-merchant-detail-summary">
        <MerchantAvatar :src="shop.avatarUrl" :name="shop.displayName" size="md" />
        <div class="min-w-0 space-y-0.5">
          <AdminCommerceStatus kind="merchant" :status="shop.status" />
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.shopId`, { id: shop.id }) }}
            · {{ t(`${PAGE}.detail.owner`, { name: shop.ownerName ?? t('admin.commerce.unknownUser') }) }}
          </p>
        </div>
      </section>
      <p v-else-if="shopFailed" data-testid="admin-merchant-detail-shop-failed" class="text-[var(--md-sys-color-on-surface-variant)]">
        {{ t(`${PAGE}.detail.loadFailed`) }}
      </p>

      <!-- 资金：可提现、提现中、已提现在前，累计与待结算在后 -->
      <section class="space-y-3" data-testid="admin-merchant-funds">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="font-medium text-[var(--md-sys-color-on-surface)]">
            {{ t(`${PAGE}.funds.title`) }}
          </h3>
          <NuxtLink
            to="/admin/commerce/withdrawals"
            data-testid="admin-merchant-funds-desk"
            class="admin-action-link admin-action-link--sm"
          >
            {{ t(`${PAGE}.funds.openDesk`) }}
            <UIcon name="i-lucide-arrow-right" class="size-3.5" />
          </NuxtLink>
        </div>
        <div v-if="fundsPending" class="grid min-h-24 place-items-center">
          <md-circular-progress indeterminate :aria-label="t('admin.common.loading')" />
        </div>
        <p
          v-else-if="fundsFailed"
          data-testid="admin-merchant-funds-failed"
          class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] p-3 text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ t(`${PAGE}.funds.loadFailed`) }}
        </p>
        <template v-else-if="funds">
          <dl class="grid gap-2 sm:grid-cols-3">
            <div class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] p-3">
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t(`${PAGE}.funds.available`) }}
              </dt>
              <dd data-testid="admin-merchant-funds-available" class="text-lg font-semibold tabular-nums">
                {{ money(funds.availableAmount) }}
              </dd>
            </div>
            <div class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] p-3">
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t(`${PAGE}.funds.withdrawing`) }}
              </dt>
              <dd data-testid="admin-merchant-funds-withdrawing" class="text-lg font-semibold tabular-nums">
                {{ money(funds.withdrawingAmount) }}
              </dd>
            </div>
            <div class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] p-3">
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t(`${PAGE}.funds.withdrawn`) }}
              </dt>
              <dd data-testid="admin-merchant-funds-withdrawn" class="text-lg font-semibold tabular-nums">
                {{ money(funds.withdrawnAmount) }}
              </dd>
            </div>
          </dl>
          <dl class="grid gap-x-4 gap-y-1.5 sm:grid-cols-[9rem_minmax(0,1fr)]">
            <dt class="text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`${PAGE}.funds.settledNet`) }}
            </dt>
            <dd data-testid="admin-merchant-funds-settled" class="tabular-nums">
              {{ money(funds.settledNetAmount) }}
              <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.funds.settledOrders`, { count: funds.settledOrders }) }}</span>
            </dd>
            <dt class="text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`${PAGE}.funds.commission`) }}
            </dt>
            <dd data-testid="admin-merchant-funds-commission" class="tabular-nums">
              {{ money(funds.settledCommissionAmount) }}
            </dd>
            <dt class="text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`${PAGE}.funds.pending`) }}
            </dt>
            <dd data-testid="admin-merchant-funds-pending" class="tabular-nums">
              {{ money(funds.pendingAmount) }} · {{ points(funds.pendingPoints) }}
            </dd>
            <dt class="text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`${PAGE}.funds.settledPoints`) }}
            </dt>
            <dd data-testid="admin-merchant-funds-points" class="tabular-nums">
              {{ points(funds.settledPoints) }}
            </dd>
          </dl>
          <p class="text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.funds.hint`) }}
          </p>
        </template>
      </section>

      <!-- 处置记录：谁、何时、为什么，把什么改成了什么 -->
      <section class="space-y-3" data-testid="admin-merchant-history">
        <h3 class="font-medium text-[var(--md-sys-color-on-surface)]">
          {{ t(`${PAGE}.history.title`) }}
        </h3>
        <div v-if="eventsPending" class="grid min-h-24 place-items-center">
          <md-circular-progress indeterminate :aria-label="t('admin.common.loading')" />
        </div>
        <p v-else-if="eventsFailed" data-testid="admin-merchant-history-failed" class="text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`${PAGE}.history.loadFailed`) }}
        </p>
        <ol v-else-if="events.length" class="space-y-3">
          <li
            v-for="event in events"
            :key="event.id"
            :data-testid="`admin-merchants-event-${event.id}`"
            class="rounded-[var(--md-sys-shape-medium)] p-3"
          >
            <p class="font-medium text-[var(--md-sys-color-on-surface)]">
              {{ t(`admin.commerce.merchantAction.${event.action}`) }}
              <span class="font-normal text-[var(--md-sys-color-on-surface-variant)]">
                · {{ t('admin.commerce.timeline.transition', { from: eventValue(event, event.fromValue), to: eventValue(event, event.toValue) }) }}
              </span>
            </p>
            <p class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ event.actorName ?? t('admin.commerce.userId', { id: event.actorUserId }) }} · {{ time(event.createdAt) }}
            </p>
            <p v-if="event.reason" class="mt-1 whitespace-pre-line break-words leading-6">
              {{ event.reason }}
            </p>
          </li>
        </ol>
        <p v-else class="text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`${PAGE}.history.empty`) }}
        </p>
      </section>
    </div>
    <template #actions>
      <button type="button" data-testid="admin-merchant-detail-close" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
        {{ t(`${PAGE}.detail.close`) }}
      </button>
    </template>
  </ModalDialog>
</template>
