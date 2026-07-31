<script setup lang="ts">
import { useI18n } from '#imports'
import PageHeader from '../components/content/common/PageHeader.vue'
import EmptyState from '../components/content/common/EmptyState.vue'
import ChannelTabs from '../components/content/navigation/ChannelTabs.vue'
import { useSeo } from '../composables/ui/useSeo'

const { t } = useI18n()
const extraTabs = [{ key: 'follow', labelKey: 'pages.community.tabs.follow' }]

useSeo({
  title: () => t('seo.community.title'),
  description: () => t('seo.community.description')
})
</script>

<template>
  <div>
    <PageHeader
      icon="i-lucide-message-square"
      :title="t('pages.community.title')"
      :description="t('pages.community.description')"
    />
    <ChannelTabs :extra-tabs="extraTabs" />
    <section class="mt-3">
      <EmptyState />
    </section>
  </div>
</template>
