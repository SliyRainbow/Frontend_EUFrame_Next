<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useRoute } from '#imports'
import StorefrontCatalog from '../../components/commerce/StorefrontCatalog.vue'
import { useStorefrontDiscovery } from '../../composables/commerce/useStorefrontDiscovery'
import { useSeo } from '../../composables/ui/useSeo'

const { t } = useI18n()
const route = useRoute()
const showDiscovery = computed(() => !route.query.category && !route.query.keyword && (!route.query.sort || route.query.sort === 'latest'))
const discovery = useStorefrontDiscovery(showDiscovery)
useSeo({
  title: () => typeof route.query.keyword === 'string' && route.query.keyword
    ? t('seo.market.searchTitle', { keyword: route.query.keyword }) : t('seo.market.title'),
  description: () => t('seo.market.description')
})
</script>

<template>
  <div data-testid="market-page" class="storefront-home mx-auto w-full max-w-[96rem] space-y-6">
    <h1 class="sr-only">{{ t('pages.market.title') }}</h1>
    <StorefrontCatalog :discovery="showDiscovery ? discovery : undefined" />
  </div>
</template>

<style scoped>
.storefront-home { container: storefront / inline-size; }
</style>
