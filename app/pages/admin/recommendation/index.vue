<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminRecommendationMetrics from '../../../components/admin/recommendation/AdminRecommendationMetrics.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['admin'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.recommendationMetrics.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminRecommendationMetrics />
</template>
