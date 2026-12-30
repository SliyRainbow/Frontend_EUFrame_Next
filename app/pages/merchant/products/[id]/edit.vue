<script setup lang="ts">
/**
 * 商户平台 · 编辑商品工作台页面。
 *
 * 加载指定本店商品的完整聚合（含全部图册、参数及规格），支持整体编辑保存或补充规格后一步发起上架。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRoute, useRuntimeConfig } from '#imports'
import PageHeader from '../../../../components/ui/PageHeader.vue'
import UnsavedChangesGuard from '../../../../components/ui/UnsavedChangesGuard.vue'
import MerchantProductEditorForm from '../../../../components/merchant/MerchantProductEditorForm.vue'
import MerchantSuspendedNotice from '../../../../components/merchant/MerchantSuspendedNotice.vue'
import EmptyState from '../../../../components/ui/EmptyState.vue'
import LoadErrorState from '../../../../components/ui/LoadErrorState.vue'
import { useAuthSession } from '../../../../composables/auth/useAuthSession'
import { useMerchantWorkspace } from '../../../../composables/commerce/useMerchantWorkspace'
import { useFeedback } from '../../../../composables/ui/useFeedback'
import { useRequestScope } from '../../../../composables/ui/useRequestScope'
import { useSeo } from '../../../../composables/ui/useSeo'
import {
  fetchMyProduct,
  updateProductWorkspace,
  type ProductWorkspaceInput
} from '../../../../features/commerce/api/merchantProduct'
import { merchantMayEdit, type Product } from '../../../../features/commerce/model/product'
import { ApiError } from '../../../../services/http'
import { routeParamId } from '../../../../utils/id'

definePageMeta({ layout: 'merchant', middleware: ['merchant'] })

const { t } = useI18n()
const route = useRoute()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const feedback = useFeedback()
const merchant = useMerchantWorkspace()
const { sessionKey, isAuthenticated } = useAuthSession()

const productId = computed(() => routeParamId(route.params.id as string | string[] | undefined))
const identity = computed(() => JSON.stringify([sessionKey.value, productId.value]))
const reads = useRequestScope(identity)
const writes = useRequestScope(identity)

const product = ref<Product | null>(null)
const loaded = ref(false)
const pending = ref(false)
const loadFailed = ref(false)
const submitting = ref(false)
const isDirty = ref(false)
const editorFormRef = ref<InstanceType<typeof MerchantProductEditorForm> | null>(null)

watch(identity, () => {
  product.value = null
  loaded.value = pending.value = loadFailed.value = submitting.value = isDirty.value = false
}, { flush: 'sync' })

watch(identity, () => {
  if (isAuthenticated.value && productId.value) void load()
})

async function load() {
  if (!productId.value) {
    loaded.value = true
    return
  }
  const request = reads.begin(true)
  if (!request.current()) return
  pending.value = true
  loadFailed.value = false
  try {
    const fetched = await fetchMyProduct(productId.value, { apiBase, signal: request.signal })
    if (!request.current()) return
    product.value = fetched
    loaded.value = true
  } catch (failure) {
    if (request.current()) loadFailed.value = true
    else if (failure instanceof ApiError) failure.silent = true
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function goBack() {
  void navigateTo('/merchant/products')
}

async function handleSubmit(payload: ProductWorkspaceInput) {
  if (!product.value || submitting.value || merchant.suspended.value) return
  const request = writes.begin()
  if (!request.current()) return
  submitting.value = true
  const previousStatus = product.value.status
  try {
    const updated = await updateProductWorkspace(product.value.id, payload, { apiBase, signal: request.signal })
    if (!request.current()) return
    if (updated.status === 'LISTED' && previousStatus !== 'LISTED') {
      feedback.success(t('merchant.products.editor.actions.listedSuccess'))
    } else if (updated.status === 'IN_REVIEW') {
      feedback.success(t('merchant.products.editor.actions.submittedForReview'))
    } else {
      feedback.success(t('merchant.products.editor.actions.changesSaved'))
    }
    editorFormRef.value?.resetDirty()
    isDirty.value = false
    await navigateTo('/merchant/products')
  } catch (failure) {
    if (!request.current() && failure instanceof ApiError) failure.silent = true
  } finally {
    if (request.current()) submitting.value = false
    request.finish()
  }
}

onMounted(() => { void load() })

useSeo({ title: () => t('merchant.products.editTitle'), robots: 'noindex,nofollow' })
</script>

<template>
  <section data-testid="merchant-product-edit-page" class="space-y-5">
    <PageHeader
      icon="i-lucide-pencil"
      :title="t('merchant.products.editTitle')"
      :description="product?.title || t('merchant.products.editor.editSubtitle')"
    >
      <template #actions>
        <md-outlined-button type="button" data-testid="merchant-product-back" @click="goBack">
          <UIcon slot="icon" name="i-lucide-arrow-left" class="size-4" />
          {{ t('merchant.products.editor.backToList') }}
        </md-outlined-button>
      </template>
    </PageHeader>

    <MerchantSuspendedNotice />

    <LoadErrorState
      v-if="loadFailed"
      data-testid="merchant-product-edit-error"
      :message="t('common.loadFailed')"
      :pending="pending || undefined"
      @retry="load"
    />

    <div v-else-if="!loaded" class="space-y-4" aria-hidden="true">
      <div class="ef-shimmer h-56 w-full rounded-[var(--md-sys-shape-large)]" />
      <div class="ef-shimmer h-48 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>

    <EmptyState
      v-else-if="!product"
      plain
      icon="i-lucide-package-x"
      :message="t('common.loadFailed')"
    />

    <EmptyState
      v-else-if="!merchant.suspended.value && !merchantMayEdit(product.status)"
      plain
      data-testid="merchant-product-edit-locked"
      icon="i-lucide-lock"
      :message="t(`merchant.products.status.${product.status.toLowerCase()}`)"
    />

    <MerchantProductEditorForm
      v-else-if="!merchant.suspended.value"
      ref="editorFormRef"
      mode="edit"
      :initial-product="product"
      :submitting="submitting"
      :require-product-review="merchant.requireProductReview.value"
      @dirty-change="isDirty = $event"
      @submit="handleSubmit"
      @cancel="goBack"
    />

    <UnsavedChangesGuard :dirty="isDirty && !submitting" />
  </section>
</template>
