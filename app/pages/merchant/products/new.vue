<script setup lang="ts">
/**
 * 商户平台 · 新建商品工作台页面。
 *
 * 支持在单页内一次性完成主图上传、单/多规格定价库存配置及图文详情编辑，并直接保存草稿或立即发起上架。
 */
import { ref } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../../../components/ui/PageHeader.vue'
import UnsavedChangesGuard from '../../../components/ui/UnsavedChangesGuard.vue'
import MerchantProductEditorForm from '../../../components/merchant/MerchantProductEditorForm.vue'
import MerchantSuspendedNotice from '../../../components/merchant/MerchantSuspendedNotice.vue'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useMerchantWorkspace } from '../../../composables/commerce/useMerchantWorkspace'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useSeo } from '../../../composables/ui/useSeo'
import { createProductWorkspace, type ProductWorkspaceInput } from '../../../features/commerce/api/merchantProduct'
import { ApiError } from '../../../services/http'

definePageMeta({ layout: 'merchant', middleware: ['merchant'] })

const { t } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const feedback = useFeedback()
const merchant = useMerchantWorkspace()
const { sessionKey } = useAuthSession()
const writes = useRequestScope(sessionKey)

const submitting = ref(false)
const isDirty = ref(false)
const editorFormRef = ref<InstanceType<typeof MerchantProductEditorForm> | null>(null)

function goBack() {
  void navigateTo('/merchant/products')
}

async function handleSubmit(payload: ProductWorkspaceInput) {
  if (submitting.value || merchant.suspended.value) return
  const request = writes.begin()
  if (!request.current()) return
  submitting.value = true
  try {
    const created = await createProductWorkspace(payload, { apiBase, signal: request.signal })
    if (!request.current()) return
    if (created.status === 'LISTED') {
      feedback.success(t('merchant.products.editor.actions.listedSuccess'))
    } else if (created.status === 'IN_REVIEW') {
      feedback.success(t('merchant.products.editor.actions.submittedForReview'))
    } else {
      feedback.success(t('merchant.products.editor.actions.draftSaved'))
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

useSeo({ title: () => t('merchant.products.createTitle'), robots: 'noindex,nofollow' })
</script>

<template>
  <section data-testid="merchant-product-create-page" class="space-y-5">
    <PageHeader
      icon="i-lucide-package-plus"
      :title="t('merchant.products.createTitle')"
      :description="t('merchant.products.editor.createSubtitle')"
    >
      <template #actions>
        <md-outlined-button type="button" data-testid="merchant-product-back" @click="goBack">
          <UIcon slot="icon" name="i-lucide-arrow-left" class="size-4" />
          {{ t('merchant.products.editor.backToList') }}
        </md-outlined-button>
      </template>
    </PageHeader>

    <MerchantSuspendedNotice />

    <MerchantProductEditorForm
      v-if="!merchant.suspended.value"
      ref="editorFormRef"
      mode="create"
      :submitting="submitting"
      :require-product-review="merchant.requireProductReview.value"
      @dirty-change="isDirty = $event"
      @submit="handleSubmit"
      @cancel="goBack"
    />

    <UnsavedChangesGuard :dirty="isDirty && !submitting" />
  </section>
</template>
