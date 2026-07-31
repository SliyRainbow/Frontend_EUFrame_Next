<script setup lang="ts">
import { useI18n } from '#imports'
import PageHeader from '../components/content/common/PageHeader.vue'
import EmptyState from '../components/content/common/EmptyState.vue'
import ChannelTabs from '../components/content/navigation/ChannelTabs.vue'
import { useSeo } from '../composables/ui/useSeo'

const { t } = useI18n()
const extraTabs = [
  { key: 'new', labelKey: 'pages.market.tabs.new' },
  { key: 'sale', labelKey: 'pages.market.tabs.sale' }
]

useSeo({
  title: () => t('seo.market.title'),
  description: () => t('seo.market.description')
})
</script>

<template>
  <div>
    <PageHeader
      icon="i-lucide-shopping-bag"
      :title="t('pages.market.title')"
      :description="t('pages.market.description')"
    />
    <ChannelTabs :extra-tabs="extraTabs" />
    <section class="mt-3">
      <EmptyState />
    </section>
  </div>
</template>
