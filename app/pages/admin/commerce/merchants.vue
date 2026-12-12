<script setup lang="ts">
/**
 * 店铺状态、分级及资金记录的管理页面。
 *
 * 操作按状态机展示，暂停和关店须提供原因，关店额外确认；详情标识保存在 URL 中。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../../../components/admin/AdminListToolbar.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
import AdminCommerceStatus from '../../../components/admin/commerce/AdminCommerceStatus.vue'
import AdminMerchantDetailDialog from '../../../components/admin/commerce/AdminMerchantDetailDialog.vue'
import AdminUserAvatar from '../../../components/admin/AdminUserAvatar.vue'
import MerchantAvatar from '../../../components/commerce/MerchantAvatar.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import {
  changeMerchantTier,
  closeMerchant,
  fetchAdminMerchants,
  fetchMerchantTiers,
  reactivateMerchant,
  suspendMerchant
} from '../../../features/commerce/api/merchantAdmin'
import {
  MERCHANT_REASON_MAX_LENGTH,
  commissionPercent,
  merchantActionRequiresReason,
  merchantCanChangeTier,
  merchantCanClose,
  merchantCanReactivate,
  merchantCanSuspend,
  type AdminMerchant,
  type MerchantStatus,
  type MerchantTier
} from '../../../features/commerce/model/merchantAdmin'
import { isValidId, routeParamId } from '../../../utils/id'

definePageMeta({ layout: 'admin', middleware: ['admin', 'administrator'] })

const PAGE = 'admin.merchants'
const PAGE_SIZE = 20

type Filter = MerchantStatus | 'ALL'
const FILTERS: Filter[] = ['ALL', 'ACTIVE', 'SUSPENDED', 'CLOSED']

/** 改状态的三个动作；调整分级另有对话框（要选分级）。 */
type StatusAction = 'SUSPEND' | 'REACTIVATE' | 'CLOSE'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
useSeo({ title: () => t(`${PAGE}.title`), robots: 'noindex,nofollow' })

function filterFromQuery(): Filter {
  const value = routeParamId(route.query.status as string | string[] | undefined).toUpperCase()
  return (FILTERS as string[]).includes(value) ? value as Filter : 'ALL'
}

function idFromQuery(): string | null {
  const value = routeParamId(route.query.id as string | string[] | undefined)
  return isValidId(value) ? value : null
}

const filter = ref<Filter>(filterFromQuery())
const rows = ref<AdminMerchant[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
const loadFailed = ref(false)
const busy = ref(false)

const tiers = ref<MerchantTier[]>([])
const tiersFailed = ref(false)
const tierByCode = computed(() => new Map(tiers.value.map((tier) => [tier.code, tier])))

const acting = ref<{ merchant: AdminMerchant, action: StatusAction } | null>(null)
const reason = ref('')
/** 关店的第二道确认：勾上才能点。 */
const closeAcknowledged = ref(false)

const tiering = ref<AdminMerchant | null>(null)
const tierCode = ref('')
const tierReason = ref('')

/** 正在看详情的店铺；null 即关闭。从列表打开时带上那一行，详情就不必再取一遍店铺。 */
const viewingId = ref<string | null>(idFromQuery())
const viewing = ref<AdminMerchant | null>(null)
const { sessionKey } = useAuthSession()
const reads = useRequestScope(() => JSON.stringify([sessionKey.value, filter.value]))
const tierReads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)
watch(sessionKey, () => {
  rows.value = []; totalPages.value = 0; totalElements.value = 0; page.value = 1
  pending.value = false; loadFailed.value = false; busy.value = false; tiers.value = []; tiersFailed.value = false
  acting.value = null; tiering.value = null; viewing.value = null; viewingId.value = null
  reason.value = ''; tierReason.value = ''; tierCode.value = ''; closeAcknowledged.value = false
}, { flush: 'sync' })

const tabs = computed<AdminToolbarTab[]>(() => FILTERS.map((key) => ({
  key,
  label: key === 'ALL' ? t(`${PAGE}.filters.all`) : t(`admin.commerce.merchantStatus.${key}`)
})))

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'shop', label: t(`${PAGE}.columns.shop`) },
  { key: 'owner', label: t(`${PAGE}.columns.owner`), width: '13.5rem' },
  { key: 'status', label: t(`${PAGE}.columns.status`), width: '7rem' },
  { key: 'tier', label: t(`${PAGE}.columns.tier`), width: '10rem' },
  { key: 'actions', label: t(`${PAGE}.columns.actions`), width: '22rem', align: 'right' }
])

const reasonRequired = computed(() => acting.value !== null && merchantActionRequiresReason(acting.value.action))
const actionValid = computed(() => {
  const length = reason.value.trim().length
  if (length > MERCHANT_REASON_MAX_LENGTH) return false
  if (reasonRequired.value && length === 0) return false
  return acting.value?.action !== 'CLOSE' || closeAcknowledged.value
})

/** 换分级只能换成别的：后端对「已经是这个分级」回 400。 */
const tierOptions = computed(() => tiers.value.filter((tier) => tier.code !== tiering.value?.tierCode))
const tierValid = computed(() => tierCode.value !== '' && tierCode.value !== tiering.value?.tierCode
  && tierReason.value.trim().length <= MERCHANT_REASON_MAX_LENGTH)

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

function fetchPage(pageNumber: number, signal: AbortSignal) {
  return fetchAdminMerchants({
    status: filter.value === 'ALL' ? null : filter.value,
    page: pageNumber,
    size: PAGE_SIZE
  }, { apiBase, signal })
}

async function load(nextPage = page.value) {
  const request = reads.begin(true)
  pending.value = true
  loadFailed.value = false
  try {
    let target = nextPage
    let result = await fetchPage(target, request.signal)
    if (!request.current()) return
    // 处置后店铺可能离开了当前筛选，最后一页空了：退回新的最后一页
    if (result.content.length === 0 && result.totalPages > 0 && target > result.totalPages) {
      target = result.totalPages
      result = await fetchPage(target, request.signal)
    }
    if (!request.current()) return
    rows.value = result.content
    page.value = target
    totalPages.value = result.totalPages
    totalElements.value = result.totalElements
  } catch (error) {
    if (!request.current()) return
    loadFailed.value = true
    handleError(error)
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

/** 分级是运营级小数据，进页取一次：列表里翻译分级代码、调整分级的选项都靠它。 */
async function loadTiers() {
  const request = tierReads.begin(true)
  try {
    const result = await fetchMerchantTiers({ apiBase, signal: request.signal })
    if (!request.current()) return
    tiers.value = result
    tiersFailed.value = false
  } catch (error) {
    if (!request.current()) return
    tiersFailed.value = true
    handleError(error)
  } finally { request.finish() }
}

function switchFilter(next: string) {
  const value = next as Filter
  if (value === filter.value) return
  filter.value = value
  void router.replace({ query: { ...route.query, status: value === 'ALL' ? undefined : value } })
  void load(1)
}

function openDetail(merchant: AdminMerchant) {
  viewing.value = merchant
  viewingId.value = merchant.id
  void router.replace({ query: { ...route.query, id: merchant.id } })
}

function closeDetail() {
  viewing.value = null
  viewingId.value = null
  void router.replace({ query: { ...route.query, id: undefined } })
}

function checkedFromEvent(event: Event): boolean {
  return (event.target as EventTarget & { checked?: boolean }).checked === true
}

function commissionLabel(rate: string | null): string {
  const percent = commissionPercent(rate)
  return percent === null ? t(`${PAGE}.commissionUnknown`) : t(`${PAGE}.commission`, { percent })
}

function tierLabel(merchant: AdminMerchant): string {
  return merchant.tierName ?? tierByCode.value.get(merchant.tierCode)?.displayName ?? merchant.tierCode
}

function openAction(merchant: AdminMerchant, action: StatusAction) {
  acting.value = { merchant, action }
  reason.value = ''
  closeAcknowledged.value = false
}

async function confirmAction() {
  const target = acting.value
  if (!target || !actionValid.value || busy.value) return
  const request = writes.begin()
  const { merchant, action } = target
  const text = reason.value.trim()
  busy.value = true
  try {
    if (action === 'SUSPEND') await suspendMerchant(merchant.id, text, { apiBase, signal: request.signal })
    else if (action === 'CLOSE') await closeMerchant(merchant.id, text, { apiBase, signal: request.signal })
    else await reactivateMerchant(merchant.id, text || null, { apiBase, signal: request.signal })
    if (!request.current()) return
    feedback.success(t(`${PAGE}.actions.${action}.done`, { name: merchant.displayName }))
    if (acting.value === target) acting.value = null
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

function openTier(merchant: AdminMerchant) {
  tiering.value = merchant
  tierCode.value = ''
  tierReason.value = ''
  if (!tiers.value.length) void loadTiers()
}

async function confirmTier() {
  const target = tiering.value
  if (!target || !tierValid.value || busy.value) return
  const request = writes.begin()
  busy.value = true
  try {
    const updated = await changeMerchantTier(target.id, { tierCode: tierCode.value, reason: tierReason.value.trim() || null }, { apiBase, signal: request.signal })
    if (!request.current()) return
    feedback.success(t(`${PAGE}.tier.done`, { name: target.displayName, tier: tierLabel(updated) }))
    if (tiering.value === target) tiering.value = null
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

onMounted(() => {
  void load(1)
  void loadTiers()
})
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-merchants-page" class="space-y-4">
    <PageHeader icon="i-lucide-building-2" :title="t(`${PAGE}.title`)" :description="t(`${PAGE}.description`)" />

    <AdminListToolbar
      test-id="admin-merchants-toolbar"
      :tabs="tabs"
      :active-key="filter"
      :tabs-label="t(`${PAGE}.filterLabel`)"
      :count-label="t(`${PAGE}.totalCount`, { count: totalElements })"
      :pending="pending"
      @update:active-key="switchFilter"
      @refresh="load()"
    />

    <LoadErrorState
      v-if="loadFailed && !rows.length"
      compact
      :message="t('admin.common.operationFailed')"
      :pending="pending"
      @retry="load()"
    />

    <DataTable
      v-else
      :columns="columns"
      :rows="rows"
      :loading="pending && !rows.length"
      :refreshing="pending && rows.length > 0"
      :empty-text="t(`${PAGE}.empty`)"
      :row-key="row => row.id"
      data-testid="admin-merchants-table"
    >
      <template #cell-shop="{ row }">
        <div class="flex min-w-0 items-center gap-3 py-1">
          <MerchantAvatar :src="(row as AdminMerchant).avatarUrl" :name="(row as AdminMerchant).displayName" size="md" />
          <div class="min-w-0">
            <p class="font-medium text-[var(--md-sys-color-on-surface)]">{{ (row as AdminMerchant).displayName }}</p>
            <p v-if="(row as AdminMerchant).summary" class="line-clamp-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ (row as AdminMerchant).summary }}
            </p>
            <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.shopId`, { id: (row as AdminMerchant).id }) }}</p>
          </div>
        </div>
      </template>

      <template #cell-owner="{ row }">
        <NuxtLink
          v-if="(row as AdminMerchant).ownerName"
          :to="`/admin/users/${(row as AdminMerchant).ownerUserId}`"
          class="admin-shop-link py-1"
        >
          <AdminUserAvatar
            :src="(row as AdminMerchant).ownerAvatarUrl"
            :name="(row as AdminMerchant).ownerName"
            size="sm"
          />
          <div class="min-w-0 leading-tight">
            <span class="block truncate text-sm font-medium">{{ (row as AdminMerchant).ownerName }}</span>
            <span class="block font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('admin.commerce.userId', { id: (row as AdminMerchant).ownerUserId }) }}
            </span>
          </div>
        </NuxtLink>
        <div v-else class="inline-flex min-w-0 max-w-full items-center gap-2 py-1">
          <AdminUserAvatar :src="null" :name="null" size="sm" muted />
          <div class="min-w-0 leading-tight">
            <span class="block truncate text-sm text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('admin.commerce.unknownUser') }}
            </span>
            <span class="block font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('admin.commerce.userId', { id: (row as AdminMerchant).ownerUserId }) }}
            </span>
          </div>
        </div>
      </template>

      <template #cell-status="{ row }">
        <AdminCommerceStatus kind="merchant" :status="(row as AdminMerchant).status" />
      </template>

      <template #cell-tier="{ row }">
        <p class="text-sm">{{ tierLabel(row as AdminMerchant) }}</p>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ commissionLabel((row as AdminMerchant).commissionRate) }}</p>
      </template>

      <template #cell-actions="{ row }">
        <div class="flex items-center justify-end gap-0.5 whitespace-nowrap">
          <md-text-button
            v-if="merchantCanSuspend((row as AdminMerchant).status)"
            :data-testid="`admin-merchants-suspend-${(row as AdminMerchant).id}`"
            :disabled="busy || undefined"
            @click="openAction(row as AdminMerchant, 'SUSPEND')"
          >
            {{ t(`${PAGE}.actions.SUSPEND.action`) }}
          </md-text-button>
          <md-text-button
            v-if="merchantCanReactivate((row as AdminMerchant).status)"
            :data-testid="`admin-merchants-reactivate-${(row as AdminMerchant).id}`"
            :disabled="busy || undefined"
            @click="openAction(row as AdminMerchant, 'REACTIVATE')"
          >
            {{ t(`${PAGE}.actions.REACTIVATE.action`) }}
          </md-text-button>
          <md-text-button
            v-if="merchantCanChangeTier((row as AdminMerchant).status)"
            :data-testid="`admin-merchants-tier-${(row as AdminMerchant).id}`"
            :disabled="busy || undefined"
            @click="openTier(row as AdminMerchant)"
          >
            {{ t(`${PAGE}.tier.action`) }}
          </md-text-button>
          <md-text-button
            v-if="merchantCanClose((row as AdminMerchant).status)"
            class="danger-action"
            :data-testid="`admin-merchants-close-${(row as AdminMerchant).id}`"
            :disabled="busy || undefined"
            @click="openAction(row as AdminMerchant, 'CLOSE')"
          >
            {{ t(`${PAGE}.actions.CLOSE.action`) }}
          </md-text-button>
          <md-text-button
            :data-testid="`admin-merchants-detail-${(row as AdminMerchant).id}`"
            @click="openDetail(row as AdminMerchant)"
          >
            {{ t(`${PAGE}.detail.action`) }}
          </md-text-button>
          <NuxtLink
            :to="`/admin/commerce/orders?merchantId=${(row as AdminMerchant).id}`"
            :data-testid="`admin-merchants-orders-${(row as AdminMerchant).id}`"
            class="admin-action-link"
          >
            {{ t(`${PAGE}.orders`) }}
            <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0" />
          </NuxtLink>
        </div>
      </template>
    </DataTable>

    <PaginationBar
      v-if="totalPages > 1"
      :current="page"
      :total-pages="totalPages"
      :total-elements="totalElements"
      :disabled="pending"
      @change="load($event)"
    />

    <!-- 暂停 / 恢复 / 关店：说清后果，暂停与关店必须写原因，关店还要勾选确认 -->
    <ModalDialog
      :open="acting !== null"
      max-width="34rem"
      :icon="acting?.action === 'CLOSE' ? 'i-lucide-octagon-x' : 'i-lucide-building-2'"
      :title="acting ? t(`${PAGE}.actions.${acting.action}.title`, { name: acting.merchant.displayName }) : ''"
      data-testid="admin-merchants-action-dialog"
      @close="acting = null"
    >
      <div v-if="acting" class="space-y-4 text-sm">
        <div
          v-if="acting.action === 'CLOSE'"
          data-testid="admin-merchants-close-warning"
          class="space-y-2 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-error-container)] p-3 leading-6 text-[var(--md-sys-color-on-error-container)]"
        >
          <p class="font-semibold">{{ t(`${PAGE}.actions.CLOSE.warningTitle`) }}</p>
          <p>{{ t(`${PAGE}.actions.CLOSE.hint`) }}</p>
        </div>
        <p v-else class="leading-6 text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`${PAGE}.actions.${acting.action}.hint`) }}
        </p>

        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ reasonRequired ? t(`${PAGE}.reasonRequired`) : t(`${PAGE}.reasonOptional`) }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="reason"
              data-testid="admin-merchants-reason"
              rows="3"
              :required="reasonRequired || undefined"
              :maxlength="MERCHANT_REASON_MAX_LENGTH"
              :placeholder="reasonRequired ? t(`${PAGE}.reasonRequired`) : t(`${PAGE}.reasonOptional`)"
              class="ui-dialog-field__input"
            />
          </label>
          <p class="ui-dialog-field__hint m-0">{{ t(`${PAGE}.reasonHint`) }}</p>
        </div>

        <label v-if="acting.action === 'CLOSE'" class="flex items-start gap-2">
          <md-checkbox
            data-testid="admin-merchants-close-ack"
            :checked="closeAcknowledged || undefined"
            @change="closeAcknowledged = checkedFromEvent($event)"
          />
          <span class="leading-6">{{ t(`${PAGE}.actions.CLOSE.acknowledge`, { name: acting.merchant.displayName }) }}</span>
        </label>
      </div>
      <template #actions>
        <button type="button" data-testid="admin-merchants-action-cancel" class="ui-dialog-btn ui-dialog-btn--text" @click="acting = null">{{ t('common.cancel') }}</button>
        <button
          type="button"
          data-testid="admin-merchants-action-confirm"
          :class="['ui-dialog-btn', acting?.action === 'CLOSE' ? 'ui-dialog-btn--danger' : 'ui-dialog-btn--primary']"
          :disabled="!actionValid || busy"
          @click="confirmAction"
        >
          {{ acting ? t(`${PAGE}.actions.${acting.action}.confirm`) : '' }}
        </button>
      </template>
    </ModalDialog>

    <!-- 调整分级：只能换成别的分级 -->
    <ModalDialog
      :open="tiering !== null"
      max-width="34rem"
      icon="i-lucide-badge-percent"
      :title="tiering ? t(`${PAGE}.tier.title`, { name: tiering.displayName }) : ''"
      data-testid="admin-merchants-tier-dialog"
      @close="tiering = null"
    >
      <div v-if="tiering" class="ui-dialog-form text-sm">
        <p class="m-0 px-0.5 text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`${PAGE}.tier.current`, { tier: tierLabel(tiering), commission: commissionLabel(tiering.commissionRate) }) }}
        </p>
        <p class="ui-dialog-lead">{{ t(`${PAGE}.tier.hint`) }}</p>
        <p v-if="tiersFailed && !tiers.length" data-testid="admin-merchants-tiers-failed" class="ui-dialog-error">
          {{ t(`${PAGE}.tier.loadFailed`) }}
        </p>
        <div v-else class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t(`${PAGE}.tier.select`) }}</span>
          <label class="ui-dialog-field ui-dialog-field--select">
            <select
              v-model="tierCode"
              data-testid="admin-merchants-tier-select"
              :aria-label="t(`${PAGE}.tier.select`)"
              class="ui-dialog-field__input"
            >
              <option
                v-for="tier in tierOptions"
                :key="tier.code"
                :value="tier.code"
                :data-testid="`admin-merchants-tier-option-${tier.code}`"
              >
                {{ tier.displayName }} · {{ commissionLabel(tier.commissionRate) }}{{ tier.description ? ` — ${tier.description}` : '' }}
              </option>
            </select>
          </label>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t(`${PAGE}.reasonOptional`) }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="tierReason"
              data-testid="admin-merchants-tier-reason"
              rows="2"
              :placeholder="t(`${PAGE}.reasonOptional`)"
              :maxlength="MERCHANT_REASON_MAX_LENGTH"
              class="ui-dialog-field__input"
            />
          </label>
        </div>
      </div>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="tiering = null">{{ t('common.cancel') }}</button>
        <button
          type="button"
          data-testid="admin-merchants-tier-confirm"
          :disabled="!tierValid || busy"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="confirmTier"
        >
          {{ t(`${PAGE}.tier.confirm`) }}
        </button>
      </template>
    </ModalDialog>

    <!-- 详情：这家店的钱与处置记录，各取各的、各自报错 -->
    <AdminMerchantDetailDialog
      :merchant-id="viewingId"
      :merchant="viewing"
      :tiers="tiers"
      @close="closeDetail"
    />
  </section>
</template>

<style scoped>
.danger-action {
  --md-text-button-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-label-text-color: var(--md-sys-color-error);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-error);
}

</style>
