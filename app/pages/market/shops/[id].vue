<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useRoute } from '#imports'
import StorefrontShopHeader from '../../../components/commerce/StorefrontShopHeader.vue'
import StorefrontCatalog from '../../../components/commerce/StorefrontCatalog.vue'
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
import { useStorefrontShop } from '../../../composables/commerce/useStorefrontShop'
import { useSeo } from '../../../composables/ui/useSeo'

const { t } = useI18n()
const route = useRoute()
const merchantId = computed(() => String(route.params.id ?? ''))
const { shop, pending, error, refresh } = useStorefrontShop(merchantId)
useSeo({ title: () => shop.value?.displayName ?? t('pages.market.shop.title'), description: () => shop.value?.summary ?? t('pages.market.description') })
</script>

<template>
  <div data-testid="storefront-shop-page" class="mx-auto w-full max-w-[96rem] space-y-6">
    <LoadErrorState v-if="error" :message="t(error.statusCode === 404 ? 'pages.market.shop.notFound' : 'pages.market.shop.loadFailed')" :retryable="error.statusCode !== 404" :pending="pending" @retry="refresh()" />
    <template v-else-if="shop">
      <StorefrontShopHeader :merchant-id="shop.id" :name="shop.displayName" :avatar-url="shop.avatarUrl" :summary="shop.summary" :show-visit="false" />
      <StorefrontCatalog :key="shop.id" :merchant-id="shop.id" />
    </template>
    <div v-else data-testid="storefront-shop-skeleton" aria-hidden="true" class="space-y-6">
      <div class="flex items-center gap-3">
        <div class="ef-shimmer size-10 rounded-full" /><div class="ef-shimmer h-6 w-48 rounded-full" />
      </div>
      <div class="ef-shimmer h-10 max-w-lg rounded-full" />
      <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
        <div v-for="index in 4" :key="index" class="ef-shimmer aspect-square rounded-[var(--md-sys-shape-large)]" />
      </div>
    </div>
  </div>
</template>
