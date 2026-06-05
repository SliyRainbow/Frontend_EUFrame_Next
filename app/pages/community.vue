<script setup lang="ts">
import { useI18n } from '#imports'
import PageHeader from '../components/content/common/PageHeader.vue'
import CardList from '../components/content/common/CardList.vue'
import ChannelTabs from '../components/content/navigation/ChannelTabs.vue'
import SocialCard from '../components/content/cards/SocialCard.vue'
import { useSeo } from '../composables/ui/useSeo'
import { getCommunitySamples } from '../mocks/sample-content'

const { t } = useI18n()
const items = getCommunitySamples()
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
      <CardList :items="items" variant="list">
        <template #default="{ item }">
          <SocialCard :data="item" />
        </template>
      </CardList>
    </section>
  </div>
</template>
